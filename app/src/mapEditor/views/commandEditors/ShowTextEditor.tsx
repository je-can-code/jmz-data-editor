import React, { useContext, useMemo } from 'react';
import { Box, TextField } from '@mui/material';
import type { CommandEditorProps } from '../../core/commands/CommandEditorRegistry.ts';
import { linesToText, parseShowText, textToLines, writeShowText, type ShowTextModel } from '../../core/commands/editors/showText.ts';
import type { MessageCodeSources, MessageSetting } from '../../core/modules/PluginModule.ts';
import { MapEventsContext } from '../commandList/commandListResources.ts';
import { useDatabaseOptions, useMessageSettings } from './editorEnvironment.tsx';
import { DraftTextField, EditorStack, FieldRow, SelectField, UneditableCommand } from './editorFields.tsx';
import { FacePicker } from './FacePicker.tsx';
import { MessagePreview, type CodeDescriber } from './MessagePreview.tsx';
import { useDraftText } from './useDraftText.ts';

/**
 * The message window's looks, in MZ's order.
 */
const BACKGROUNDS = [
  { value: 0, label: 'Window' },
  { value: 1, label: 'Dim' },
  { value: 2, label: 'Transparent' },
];

/**
 * Where the message window sits, in MZ's order.
 */
const POSITIONS = [
  { value: 0, label: 'Top' },
  { value: 1, label: 'Middle' },
  { value: 2, label: 'Bottom' },
];

/**
 * Gathers what the plugin modules' settings can offer a message, and name its codes from: the events of the map its
 * list is on, null for a list on no map, as a common event's is, and the database's actors.
 * @returns {MessageCodeSources} The events and the actors.
 */
const useMessageCodeSources = (): MessageCodeSources =>
{
  const events = useContext(MapEventsContext);
  const actors = useDatabaseOptions('actor');
  return { events, actors };
};

/**
 * Names a code of the message for the preview's chip by the first module setting that knows it, such as who a bubble
 * floats over; every code no setting knows keeps the preview's own words.
 * @param {readonly MessageSetting[]} settings The settings the plugin modules add.
 * @param {MessageCodeSources} sources What they name a code's argument from.
 * @returns {CodeDescriber} What names the codes.
 */
const describerOf = (settings: readonly MessageSetting[], sources: MessageCodeSources): CodeDescriber =>
{
  return (code, argument) =>
  {
    const words = settings
      .map(setting => setting.describeCode(code, argument, sources))
      .find(described => described !== null);
    return words ?? null;
  };
};

/**
 * The message's text box, which keeps its own copy of the text so typing never loses the caret, and hands it on once
 * per burst of typing, so a line typed is one step in history; the preview follows every key.
 * @param {{ text: string, onChange: (text: string) => void, describeCode: CodeDescriber }} props The text, what to do
 * with a change, and what names the preview's chips from what the plugin modules know.
 * @returns {React.JSX.Element} The text box and its preview.
 */
const MessageText = (props: { text: string; onChange: (text: string) => void; describeCode: CodeDescriber }) =>
{
  const [ draft, change, finish ] = useDraftText(props.text, props.onChange);
  const lineCount = draft === '' ? 0 : draft.split('\n').length;

  return (
    <>
      <TextField
        multiline
        fullWidth
        minRows={4}
        label={'Text'}
        value={draft}
        helperText={lineCount === 1 ? '1 line' : `${lineCount} lines`}
        onChange={event => change(event.target.value)}
        onBlur={finish}
        slotProps={{ htmlInput: { spellCheck: true } }}
      />
      <MessagePreview text={draft} describeCode={props.describeCode}/>
    </>
  );
};

/**
 * Edits a Show Text command: the face, the speaker, the window's look and place, the settings the enabled plugins add
 * (such as who the message floats over), and the text, with no cap on its lines and a preview of what its escape codes
 * draw.
 * @param {CommandEditorProps} props The command, its lines and what to do with a change.
 * @returns {React.JSX.Element} The editor.
 */
const ShowTextEditor = (props: CommandEditorProps) =>
{
  const { command, continuation, onChange } = props;
  const model = useMemo(() => parseShowText(command, continuation), [ command, continuation ]);

  // React reads the same hooks on every draw, so these come before a command too broken to edit returns early.
  const settings = useMessageSettings();
  const sources = useMessageCodeSources();
  if (model === null)
  {
    return <UneditableCommand command={command}/>;
  }

  const change = (next: ShowTextModel) =>
  {
    const written = writeShowText(command, continuation, next);
    onChange(written.command, written.continuation);
  };

  // the text box and every module setting read and rewrite the one text, a line per line of the command.
  const text = linesToText(model.lines);
  const changeText = (next: string) => change({ ...model, lines: textToLines(next) });

  return (
    <EditorStack>
      <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <FacePicker faceName={model.faceName} faceIndex={model.faceIndex}
          onChange={(faceName, faceIndex) => change({ ...model, faceName, faceIndex })}/>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, flex: 1, minWidth: 240 }}>
          <DraftTextField size={'small'} label={'Speaker'} value={model.speakerName}
            onText={speakerName => change({ ...model, speakerName })}/>
          <FieldRow>
            <SelectField label={'Window'} value={model.background} options={BACKGROUNDS} width={150}
              onChange={background => change({ ...model, background })}/>
            <SelectField label={'Position'} value={model.position} options={POSITIONS} width={150}
              onChange={position => change({ ...model, position })}/>
          </FieldRow>
          {settings.map(setting => <setting.component key={setting.id} text={text} onText={changeText} sources={sources}/>)}
        </Box>
      </Box>
      <MessageText text={text} onChange={changeText} describeCode={describerOf(settings, sources)}/>
    </EditorStack>
  );
};

export { ShowTextEditor };
