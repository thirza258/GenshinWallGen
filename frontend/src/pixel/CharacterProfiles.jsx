import { useMemo } from "react";
import CharacterPreview from "./CharacterPreview";
import { figureArea, useCharacterPreviews } from "./characterPreviews.js";
import { BODY_FRAME_PROFILES, PRESENTATION_PROFILES } from "./character-engine/profiles.js";

const PREVIEW_SIZE = 64;
// The cards are small, so their figures are drawn larger and cropped to fit.
const CARD_SIZE = 96;
const CARD_PADDING = 3;
// Everything that hides the body. Silhouette previews show the build itself.
const PLAIN = {
  view: "front", pose: "standing", animation: "none", outerwear: "none", scarf: "none", weapon: "none",
  wings: "none", tail: "none", aura: "none", accessory: "none", accessory2: "none", headwear: "none",
  topStyle: "tank-top", bottomStyle: "leggings", fit: "fitted", chestArmor: "none", shoulderArmor: "none",
  legArmor: "none", hairstyle: "short", hairVolume: 30, facialHair: "none", hairAccessory: "none", ahoge: false,
  species: "human", earShape: "round", footwear: "none", gloves: "none", beltStyle: "none",
};

// A square around every figure of a group.
function sharedCrop(images) {
  const area = figureArea(images, CARD_PADDING);
  if (!area) return null;
  const span = Math.max(area.width, area.height);
  return {
    x: Math.floor(area.x + (area.width - span) / 2), y: Math.floor(area.y + (area.height - span) / 2), width: span, height: span,
  };
}

function ProfileGroup({ group, title, help, profiles, active, images, baseline, crop, onPick, locked }) {
  return (
    <div className="pg-profile-group">
      <div className="pg-profile-heading">
        <span>{title}</span>
        <small>{locked ? "Locked" : help}</small>
      </div>
      <div className="pg-profile-cards" role="radiogroup" aria-label={title}>
        {Object.entries(profiles).map(([id, profile]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={active === id}
            className={active === id ? "active" : ""}
            disabled={locked}
            title={profile.summary}
            onClick={() => onPick(id)}
          >
            <CharacterPreview image={images[`${group}:${id}`]} against={baseline} crop={crop} mode="silhouette" label={`${profile.label} silhouette`} />
            {profile.label}
          </button>
        ))}
      </div>
      <p className="pg-small">{profiles[active]?.summary}</p>
    </div>
  );
}

// Silhouette pickers for the two profile controls and a before/after of what
// they currently change on the finished character.
export default function CharacterProfiles({ config, onChange }) {
  const locked = config.locked || [];
  const { genderPresentation, presentationStrength, bodyFrame } = config.params;
  // A weak setting would make every card look alike, so cards show at least 70%.
  const strength = Math.max(70, Number(presentationStrength) || 0);
  const cells = useMemo(() => {
    const plain = (id, params) => ({ id, width: CARD_SIZE, height: CARD_SIZE, params: { ...PLAIN, ...params } });
    const finished = (id, params) => ({ id, width: PREVIEW_SIZE, height: PREVIEW_SIZE, params });
    return [
      plain("baseline", { genderPresentation: "neutral", bodyFrame: "average" }),
      ...Object.keys(PRESENTATION_PROFILES).map((id) =>
        plain(`presentation:${id}`, { genderPresentation: id, presentationStrength: strength, bodyFrame: "average" })),
      ...Object.keys(BODY_FRAME_PROFILES).map((id) => plain(`frame:${id}`, { bodyFrame: id, genderPresentation: "neutral" })),
      finished("before", { genderPresentation: "neutral", bodyFrame: "average" }),
      finished("after", {}),
    ];
  }, [strength]);
  const { images } = useCharacterPreviews(config, cells, { together: true });
  const { baseline, before, after } = images;
  const crop = useMemo(
    () => sharedCrop(Object.entries(images).filter(([id]) => !["before", "after"].includes(id)).map(([, image]) => image)),
    [images],
  );
  const changed = useMemo(() => {
    if (!before || !after) return 0;
    const color = (image, index) => (image.pixels[index] < 0 ? "" : image.palette[image.pixels[index]]);
    return before.pixels.filter((_, index) => color(before, index) !== color(after, index)).length;
  }, [before, after]);
  return (
    <div className="pg-profiles">
      <ProfileGroup
        group="presentation"
        title="Presentation"
        help={`${presentationStrength}% strength`}
        profiles={PRESENTATION_PROFILES}
        active={genderPresentation}
        images={images}
        baseline={baseline}
        crop={crop}
        onPick={(id) => onChange("genderPresentation", id)}
        locked={locked.includes("genderPresentation")}
      />
      <ProfileGroup
        group="frame"
        title="Body frame"
        help="Added on top of your sliders"
        profiles={BODY_FRAME_PROFILES}
        active={bodyFrame}
        images={images}
        baseline={baseline}
        crop={crop}
        onPick={(id) => onChange("bodyFrame", id)}
        locked={locked.includes("bodyFrame")}
      />
      <div className="pg-before-after">
        <figure>
          <CharacterPreview image={before} label="Character without presentation and body frame" />
          <figcaption>Without profiles</figcaption>
        </figure>
        <figure>
          <CharacterPreview image={after} label="Character with the current profiles" />
          <figcaption>Current</figcaption>
        </figure>
        <p className="pg-small">
          {changed
            ? `${changed} pixels change at ${PREVIEW_SIZE}px. Hair, clothing choices and colors stay as you set them.`
            : "The current profiles do not change this character."}
        </p>
      </div>
      <p className="pg-small pg-profile-legend">
        <span><i className="added" /> added</span> <span><i className="removed" /> removed</span>
        <span>compared with a neutral average build</span>
      </p>
    </div>
  );
}
