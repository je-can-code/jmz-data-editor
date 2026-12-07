import { RPG_BaseDomainModel } from '@core/domain/entities/RPG_BaseDomainModel.ts';
import RPG_Actor = Rmmz.Implementations.RPG_Actor;
import RPG_Trait = Rmmz.Data.RPG_Trait;

/**
 * Domain model representing an RPG Maker MZ Actor: one of the characters the player controls.
 *
 * Every field RPG Maker stores has a field here, so the Actors board edits it directly. The note's tags do not:
 * the note is the only place a tag lives. Each control that edits a tag reads the note through that tag's parser
 * when it draws, and writes the whole note back, so the Note tab and the controls can never disagree, and a tag
 * typed by hand in the Note tab is saved exactly as typed.
 */
class RPG_ActorDomainModel extends RPG_BaseDomainModel<RPG_Actor>
{
  /**
   * The title shown beside the actor's name on the status screen, written as the author typed it, quotes and all.
   */
  public nickname: string;

  /**
   * The actor's description on the status screen, text codes and all.
   */
  public profile: string;

  /**
   * The class the actor starts in.
   */
  public classId: number;

  /**
   * The level the actor starts at. Nothing in the engine caps it, so it can sit past 99.
   */
  public initialLevel: number;

  /**
   * The actor's own level cap, as RPG Maker stores it. At 99 or more, J-LevelMaster uses its default max level
   * instead, which is every actor's in Chef Adventure, so the Actors board shows it and never writes it.
   */
  public maxLevel: number;

  public faceName: string;
  public faceIndex: number;
  public characterName: string;
  public characterIndex: number;

  /**
   * The side-view battler's sheet, from img/sv_actors.
   */
  public battlerName: string;

  /**
   * The starting equipment: one item id per equipment slot, in slot order, with 0 for nothing. A row RPG Maker saved
   * holds one per slot its project had, so two actors' lists can differ in length, and that is kept as it is.
   */
  public equips: number[];

  public traits: RPG_Trait[];

  constructor(rmmz: RPG_Actor)
  {
    super(rmmz);

    this.nickname = rmmz.nickname;
    this.profile = rmmz.profile;
    this.classId = rmmz.classId;
    this.initialLevel = rmmz.initialLevel;
    this.maxLevel = rmmz.maxLevel;
    this.faceName = rmmz.faceName;
    this.faceIndex = rmmz.faceIndex;
    this.characterName = rmmz.characterName;
    this.characterIndex = rmmz.characterIndex;
    this.battlerName = rmmz.battlerName;
    this.equips = [ ...rmmz.equips ];
    this.traits = rmmz.traits.map((trait) => ({ ...trait }));
  }

  public toRmmz(): RPG_Actor
  {
    return {
      ...this._original,
      id: this.id,
      name: this.name,
      note: this.syncNote(),
      nickname: this.nickname,
      profile: this.profile,
      classId: this.classId,
      initialLevel: this.initialLevel,
      maxLevel: this.maxLevel,
      faceName: this.faceName,
      faceIndex: this.faceIndex,
      characterName: this.characterName,
      characterIndex: this.characterIndex,
      battlerName: this.battlerName,
      equips: [ ...this.equips ],
      traits: this.traits.map((trait) => ({ ...trait })),
    };
  }

  /**
   * Hands the note back as it is. Every tag control has already written its tag into the note, so there is nothing
   * left to sync.
   * @returns {string} The note.
   */
  protected syncNote(): string
  {
    return this.note;
  }
}

export { RPG_ActorDomainModel };
