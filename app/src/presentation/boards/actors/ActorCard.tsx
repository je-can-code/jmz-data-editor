import { Box, Typography } from '@mui/material';
import { RPG_ActorDomainModel } from '@core/domain/entities/RPG_ActorDomainModel.ts';
import { Face } from '@mapEditor/views/commandEditors/FacePicker.tsx';
import { useEditorEnvironment } from '@mapEditor/views/commandEditors/editorEnvironment.tsx';
import { CharacterCell, useCharacterSheetImage } from '@mapEditor/views/eventPage/characterSheetParts.tsx';

/**
 * How big the card draws the face, and the walking sprite and battler beside it.
 */
const FACE_SIZE = 72;
const SPRITE_SIZE = 56;

/**
 * The size of one frame of a side-view battler sheet, which is how much of the sheet the card shows.
 */
const BATTLER_FRAME_SIZE = 64;

/**
 * What the actor's card takes.
 */
type ActorCardProps = {
  readonly actor: RPG_ActorDomainModel;

  /**
   * The name of the actor's class, as the card shows it.
   */
  readonly className: string;

  /**
   * The max level the game holds the actor to, or null while the level settings load.
   */
  readonly maxLevel: number | null;
};

/**
 * The first frame of a side-view battler sheet: standing ready, facing left, as the battle screen first shows it.
 * @param {{ url: string }} props Where the sheet is.
 * @returns {React.JSX.Element} The frame.
 */
const BattlerFrame = (props: { url: string }) =>
{
  return (
    <Box
      aria-label={'Battler'}
      sx={{
        width: BATTLER_FRAME_SIZE,
        height: BATTLER_FRAME_SIZE,
        flexShrink: 0,
        borderRadius: 0.5,
        bgcolor: 'action.hover',
        backgroundImage: `url("${props.url}")`,
        backgroundPosition: '0 0',
        backgroundRepeat: 'no-repeat',
        imageRendering: 'pixelated',
      }}
    />
  );
};

/**
 * The actor at a glance, above every tab: the face, the name and nickname, the class, the levels it starts at and
 * stops at, and the walking sprite and battler. It only shows; every change happens in the tabs below it.
 * @param {ActorCardProps} props The actor, its class's name and its max level.
 * @returns {React.JSX.Element} The card.
 */
const ActorCard = (props: ActorCardProps) =>
{
  const { actor, className, maxLevel } = props;
  const { api } = useEditorEnvironment();
  const characterSheet = useCharacterSheetImage(actor.characterName);
  const faceUrl = api === null || actor.faceName === ''
    ? null
    : api.imageUrl('faces', actor.faceName);
  const battlerUrl = api === null || actor.battlerName === ''
    ? null
    : api.imageUrl('sv_actors', actor.battlerName);
  const maxLevelText = maxLevel === null
    ? '–'
    : String(maxLevel);

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, p: 1.5, border: 1, borderColor: 'divider', borderRadius: 1 }}>
      <Face url={faceUrl} index={actor.faceIndex} size={FACE_SIZE}/>
      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
        <Typography variant={'h6'} noWrap>
          {actor.name === '' ? 'Unnamed actor' : actor.name}
        </Typography>
        {actor.nickname === ''
          ? null
          : <Typography variant={'body2'} color={'text.secondary'} noWrap>{actor.nickname}</Typography>}
        <Typography variant={'body2'} noWrap>
          {`${className} · Lv ${actor.initialLevel} → ${maxLevelText}`}
        </Typography>
      </Box>
      {actor.characterName === ''
        ? null
        : (
          <CharacterCell sheet={characterSheet} characterName={actor.characterName}
            characterIndex={actor.characterIndex} direction={2} pattern={1} size={SPRITE_SIZE}/>
        )}
      {battlerUrl === null
        ? null
        : <BattlerFrame url={battlerUrl}/>}
    </Box>
  );
};

export { ActorCard };
