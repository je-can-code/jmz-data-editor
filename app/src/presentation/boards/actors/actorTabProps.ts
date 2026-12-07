import { RPG_ActorDomainModel } from '@core/domain/entities/RPG_ActorDomainModel.ts';
import { RPG_ClassDomainModel } from '@core/domain/entities/RPG_ClassDomainModel.ts';

/**
 * What every tab of the Actors board takes: the actor, its class, and the two ways to change the actor.
 */
type ActorTabProps = {
  /**
   * The actor being edited.
   */
  readonly actor: RPG_ActorDomainModel;

  /**
   * The actor's class, or null when its class id names no class.
   */
  readonly actorClass: RPG_ClassDomainModel | null;

  /**
   * Changes fields of the actor.
   */
  readonly patch: (partial: Partial<RPG_ActorDomainModel>) => void;

  /**
   * Takes the actor's whole note after a tag control has written into it. A note that comes back unchanged changes
   * nothing, so visiting a control never lights Save.
   */
  readonly writeNote: (note: string) => void;
};

export type { ActorTabProps };
