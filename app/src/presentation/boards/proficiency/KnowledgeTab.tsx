import { type ChangeEvent, useRef, useState } from 'react';
import {
  Box,
  Checkbox,
  Grid,
  ListItemText,
  MenuItem,
  Select,
  TextField,
  Typography,
} from '@mui/material';
import { Psychology } from '@mui/icons-material';
import KeyTextField from '@components/core/KeyTextField.tsx';
import { BoardEmptyState } from '@presentation/components/board/BoardEmptyState.tsx';
import { BoardNotice } from '@presentation/components/board/BoardNotice.tsx';
import { BoardSectionCard } from '@presentation/components/board/BoardSectionCard.tsx';
import {
  VIRTUALIZED_SIDEBAR_DEFAULT_ITEM_SIZE,
  VIRTUALIZED_SIDEBAR_DEFAULT_LABEL_MIN_CH,
  VIRTUALIZED_SIDEBAR_DEFAULT_LIST_HEIGHT,
  VirtualizedSidebarList,
} from '@presentation/components/board/VirtualizedSidebarList.tsx';
import type { VirtualizedSidebarRow } from '@presentation/components/board/VirtualizedSidebarList.tsx';
import { IconIndexField } from '@presentation/components/icons/IconIndexField.tsx';
import { useBoardNotice } from '@presentation/hooks/useBoardNotice.ts';
import { useListRows } from '@presentation/hooks/useListRows.ts';
import ConfigFilenames from '@core/enums/ConfigFilenames.ts';
import { CLEAN_KEY_LISTS } from '@services/rows/KeyNormalizers.ts';
import { keyedByKey, RowIdentities } from '@services/rows/RowIdentity.ts';
import { SystemService } from '@services/SystemService.ts';

import KnowledgeTag = Proficiency.KnowledgeTag;
import SkillTypeMapping = Proficiency.SkillTypeMapping;

/**
 * The properties required to author what knowledge exists and where it comes from.
 */
type KnowledgeTabProps = {
  /** The kinds of knowledge as they currently stand. */
  tags: KnowledgeTag[];
  /** Called with the full replacement list whenever a field of a kind changes. */
  onTagsChange: (updated: KnowledgeTag[]) => void;
  /** Rewrites the kinds through an updater run against the list as it stands; the list tools write this way. */
  onTagsEdit: (update: (current: KnowledgeTag[]) => KnowledgeTag[]) => void;
  /** Which kinds each skill type produces, keyed by skill type id. */
  mapping: SkillTypeMapping;
  /** Called with the full replacement mapping whenever it changes. */
  onMappingChange: (updated: SkillTypeMapping) => void;
};

/**
 * How the list tools know a kind of knowledge: by its key.
 */
const TAG_IDENTITY = keyedByKey<KnowledgeTag>();

/**
 * Builds a blank kind of knowledge, ready to be named.
 * @returns {KnowledgeTag} An empty tag row.
 */
const buildEmptyTag = (): KnowledgeTag =>
{
  return {
    key: '',
    name: '',
    iconIndex: 0,
    description: '',
  };
};

/**
 * The kinds of knowledge the party accumulates by using skills, and which skills produce which.
 *
 * A kind of knowledge is a name for a balance and nothing more; what it means is entirely up to what
 * you map onto it and what you let it buy. The game never knows the difference between one kind and
 * another, so a new one costs nothing but a row here.
 *
 * A skill type left unticked produces nothing at all. That is how the hundreds of passives, tool skills
 * and item skills stay out of the economy without anybody listing them - and it means a skill type
 * added later stays silent until somebody says otherwise.
 * @param {KnowledgeTabProps} props The tags, the mapping, and their change handlers.
 */
const KnowledgeTab = ({ tags, onTagsChange, onTagsEdit, mapping, onMappingChange }: KnowledgeTabProps) =>
{
  //region state
  const [ selectedIndex, setSelectedIndex ] = useState<number>(0);
  const listWrapperRef = useRef<HTMLDivElement | null>(null);
  const { notice, notify, close } = useBoardNotice();
  //endregion state

  // the selection is held as an index so that adding and removing rows keeps the cursor somewhere sensible.
  const selectedTag = tags[ selectedIndex ] ?? null;

  // add, clone, delete, move, copy and paste kinds of knowledge; a new kind's key is minted clean, so it reads as typed.
  const rowTools = useListRows<KnowledgeTag, KnowledgeTag>({
    listId: `${ConfigFilenames.Proficiency}#knowledgeTags`,
    listLabel: 'Kinds of knowledge',
    identity: TAG_IDENTITY,
    rows: tags,
    edit: onTagsEdit,
    toRow: (tag) => tag,
    fromRow: (row) => row,
    blankRow: buildEmptyTag,
    selectedIndex,
    onSelectIndex: setSelectedIndex,
    listWrapperRef,
    notify,
    addSeed: CLEAN_KEY_LISTS.knowledge.seed,
  });

  //region updates
  /**
   * Applies a partial change to the selected kind of knowledge.
   * @param {Partial<KnowledgeTag>} patch The fields that changed.
   */
  const patchSelectedTag = (patch: Partial<KnowledgeTag>) =>
  {
    if (selectedTag === null)
    {
      return;
    }

    const updated = [ ...tags ];
    updated[ selectedIndex ] = {
      ...selectedTag,
      ...patch,
    };

    onTagsChange(updated);
  };

  /**
   * Updates the name shown on the currency strip.
   * @param {ChangeEvent<HTMLInputElement>} event The field's change event.
   */
  const handleNameOnChangeEvent = (event: ChangeEvent<HTMLInputElement>) =>
  {
    patchSelectedTag({ name: event.target.value });
  };

  /**
   * Updates the icon shown beside the amount.
   * @param {number} value The chosen icon index.
   */
  const handleIconIndexOnChangeEvent = (value: number) =>
  {
    patchSelectedTag({ iconIndex: value });
  };

  /**
   * Updates the note describing what this kind of knowledge represents.
   * @param {ChangeEvent<HTMLInputElement>} event The field's change event.
   */
  const handleDescriptionOnChangeEvent = (event: ChangeEvent<HTMLInputElement>) =>
  {
    patchSelectedTag({ description: event.target.value });
  };

  /**
   * Replaces which kinds of knowledge a single skill type produces.
   * @param {number} skillTypeId The skill type being changed.
   * @param {string[]} tagKeys The kinds it now produces.
   */
  const handleMappingOnChangeEvent = (skillTypeId: number, tagKeys: string[]) =>
  {
    const updated = { ...mapping };

    // a skill type producing nothing is dropped outright rather than stored as an empty list, because
    // absence is what the game reads as "this teaches nothing".
    if (tagKeys.length === 0)
    {
      delete updated[ String(skillTypeId) ];
    }
    else
    {
      updated[ String(skillTypeId) ] = tagKeys;
    }

    onMappingChange(updated);
  };
  //endregion updates

  //region render
  /**
   * Resolves one row of the tag list, with the kind's own icon.
   * @param {number} index The row being drawn.
   * @returns {VirtualizedSidebarRow} The row.
   */
  const getRow = (index: number): VirtualizedSidebarRow =>
  {
    const tag = tags[ index ];
    if (tag === undefined)
    {
      return { type: 'spacer' };
    }

    // an unnamed row still needs to be findable, or a kind with its key cleared looks like it never arrived.
    const label = tag.key.length > 0
      ? `${tag.key}: ${tag.name}`
      : '(unnamed)';

    return {
      type: 'item',
      label,
      iconIndex: tag.iconIndex,
    };
  };

  /**
   * Renders one skill type's row of the mapping.
   * @param {string} skillTypeName The name of the skill type.
   * @param {number} skillTypeId Its id, which is its index in the system list.
   */
  const renderMappingRow = (skillTypeName: string, skillTypeId: number) =>
  {
    const selected = mapping[ String(skillTypeId) ] ?? [];

    return (
      <Grid container key={skillTypeId} alignItems={'center'} sx={{ mb: 1 }}>
        <Grid size={4}>
          <Typography variant={'body2'}>{`${skillTypeId}: ${skillTypeName}`}</Typography>
        </Grid>
        <Grid size={8}>
          <Select
            multiple
            displayEmpty
            size={'small'}
            fullWidth
            value={selected}
            onChange={(event) => handleMappingOnChangeEvent(skillTypeId, event.target.value as string[])}
            renderValue={(picked) => ((picked as string[]).length === 0
              ? 'Teaches nothing'
              : (picked as string[]).join(', '))}
          >
            {tags.map((tag) => (
              <MenuItem key={tag.key} value={tag.key}>
                <Checkbox checked={selected.includes(tag.key)}/>
                <ListItemText primary={tag.name.length > 0
                  ? tag.name
                  : tag.key}/>
              </MenuItem>
            ))}
          </Select>
        </Grid>
      </Grid>
    );
  };
  //endregion render

  return <>
    <Grid container rowSpacing={2} columnSpacing={2} sx={{ height: '100%' }}>
      <Grid size={4}>
        <BoardSectionCard title={'Kinds of Knowledge'} density={'compact'}>
          <Box sx={{ height: '35vh', display: 'flex', flexDirection: 'column' }}>
            <VirtualizedSidebarList
              itemCount={tags.length}
              itemSize={VIRTUALIZED_SIDEBAR_DEFAULT_ITEM_SIZE}
              listHeight={VIRTUALIZED_SIDEBAR_DEFAULT_LIST_HEIGHT}
              labelMinCh={VIRTUALIZED_SIDEBAR_DEFAULT_LABEL_MIN_CH}
              selectedIndex={selectedIndex}
              getRow={getRow}
              onSelectIndex={setSelectedIndex}
              listWrapperRef={listWrapperRef}
              fillContainer
              rowTools={rowTools}
            />
          </Box>
        </BoardSectionCard>
      </Grid>

      <Grid
        size={8}
        sx={{
          position: 'sticky',
          top: 0,
          alignSelf: 'flex-start',
        }}
      >
        {selectedTag !== null
          ? (
            <BoardSectionCard title={'Knowledge'}>
              <Grid container rowSpacing={2} columnSpacing={2} alignItems={'flex-start'}>
                <Grid size={6}>
                  {/*
                    the key can only carry letters, digits, and underscores, so anything else is refused as it is
                    typed rather than accepted here and rejected by the game at boot.
                  */}
                  <KeyTextField
                    value={selectedTag.key}
                    onChange={(key) => patchSelectedTag({ key })}
                    normalize={CLEAN_KEY_LISTS.knowledge.normalize}
                    takenKeys={RowIdentities.otherKeys(TAG_IDENTITY, tags, selectedIndex)}
                    helperText={'Letters, numbers, and underscores.'}
                  />
                </Grid>

                <Grid size={6}>
                  <TextField
                    variant={'outlined'}
                    label={'Name'}
                    value={selectedTag.name}
                    onChange={handleNameOnChangeEvent}
                    size={'small'}
                    fullWidth
                    helperText={'Shown beside the amount in the menu.'}
                  />
                </Grid>

                <Grid size={12}>
                  <IconIndexField
                    value={selectedTag.iconIndex}
                    onChange={handleIconIndexOnChangeEvent}
                  />
                </Grid>

                <Grid size={12}>
                  <TextField
                    variant={'outlined'}
                    label={'Description'}
                    value={selectedTag.description}
                    onChange={handleDescriptionOnChangeEvent}
                    size={'small'}
                    multiline
                    fullWidth
                    rows={3}
                    helperText={'What this kind of knowledge represents. For your reference while authoring.'}
                  />
                </Grid>
              </Grid>
            </BoardSectionCard>
          )
          : (
            <BoardEmptyState
              icon={<Psychology sx={{ fontSize: 48, color: 'text.disabled', mb: 1 }}/>}
              message={'Select a kind of knowledge from the list, or add one with the button under it.'}
            />
          )}
      </Grid>

      <Grid size={12}>
        <BoardSectionCard title={'What Each Skill Type Teaches'}>
          <Typography variant={'body2'} sx={{ mb: 2 }}>
            Using a skill teaches whatever its type is set to teach here. A type left empty teaches
            nothing at all.
          </Typography>

          {SystemService.skillTypes.map((skillTypeName, skillTypeId) => (skillTypeName.length > 0
            ? renderMappingRow(skillTypeName, skillTypeId)
            : null))}
        </BoardSectionCard>
      </Grid>
    </Grid>

    <BoardNotice notice={notice} onClose={close}/>
  </>;
};

export { KnowledgeTab };