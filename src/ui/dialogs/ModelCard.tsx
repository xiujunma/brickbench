import type { ReactNode } from 'react';
import type { ModelInfo } from '../../core/cloud/protocol';
import { thumbnailUrl } from '../../state/cloudApi';
import { Icon } from '../components/Icon';

const DATE = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export function bricksText(count: number): string {
  return `${count.toLocaleString('en')} ${count === 1 ? 'brick' : 'bricks'}`;
}

export function dateText(time: number): string {
  return DATE.format(new Date(time));
}

/** A model's picture, or a brick for one that has none. */
export function ModelPicture({ url }: { readonly url: string | null }) {
  return url === null ? <Icon name="brick" size={40} /> : <img src={url} alt="" loading="lazy" width={240} height={180} />;
}

/** The picture of a model online. */
export function OnlinePicture({ model }: { readonly model: ModelInfo }) {
  return <ModelPicture url={model.hasThumbnail ? thumbnailUrl(model) : null} />;
}

type Props = {
  readonly name: string;
  readonly picture: ReactNode;
  /** Under the name: who made it, when it was saved, how it stands. */
  readonly details: ReactNode;
  readonly actions: ReactNode;
  /** Shown under the actions, such as a report being written. */
  readonly children?: ReactNode;
};

/** A model in a list, as a picture with its name, a line about it and what can be done with it. */
export function ModelCard({ name, picture, details, actions, children }: Props) {
  return (
    <li className="model-card" aria-label={name}>
      <div className="model-card-picture">{picture}</div>
      <div className="model-card-text">
        <h3 className="model-card-name" title={name}>
          {name}
        </h3>
        <p className="model-card-details">{details}</p>
      </div>
      <div className="model-card-actions">{actions}</div>
      {children}
    </li>
  );
}
