import { useEffect, useMemo, useRef, useState } from "react";
import { BODY_FRAME_PROFILES, PRESENTATION_PROFILES } from "./character-engine/profiles.js";
import { generate, validateGeneratorConfig } from "./generators/index.js";
import { rasterizeRig } from "./generators/animation/keyframes.js";

const PREVIEW_SIZE = 64;
// The cards are small, so their figures are drawn larger and cropped to fit.
const CARD_SIZE = 96;
const CARD_PADDING = 3;
const SETTLE_MS = 120;
// Everything that hides the body. Silhouette previews show the build itself.
const PLAIN = {
  view: "front", pose: "standing", animation: "none", outerwear: "none", scarf: "none", weapon: "none",
  wings: "none", tail: "none", aura: "none", accessory: "none", accessory2: "none", headwear: "none",
  topStyle: "tank-top", bottomStyle: "leggings", fit: "fitted", chestArmor: "none", shoulderArmor: "none",
  legArmor: "none", hairstyle: "short", hairVolume: 30, facialHair: "none", hairAccessory: "none", ahoge: false,
  species: "human", earShape: "round", footwear: "none", gloves: "none", beltStyle: "none",
};

function previewImage(config, params, size = PREVIEW_SIZE) {
  try {
    const result = generate(
      validateGeneratorConfig({ ...config, width: size, height: size, batch: 1, params: { ...config.params, ...params } }),
    );
    return {
      size,
      palette: result.palette,
      pixels: rasterizeRig(result.rig, result.frames[0].pose, size, size, { pixelSnap: true }),
    };
  } catch {
    return null;
  }
}

// The smallest square around every figure of a group. One crop for all cards
// keeps their sizes comparable.
function sharedCrop(images) {
  let left = CARD_SIZE, top = CARD_SIZE, right = 0, bottom = 0;
  for (const image of images) {
    image?.pixels.forEach((value, index) => {
      if (value < 0) return;
      const x = index % image.size;
      const y = Math.floor(index / image.size);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    });
  }
  if (right < left) return null;
  const span = Math.max(right - left, bottom - top) + 1 + CARD_PADDING * 2;
  return { x: Math.floor((left + right + 1 - span) / 2), y: Math.floor((top + bottom + 1 - span) / 2), span };
}

function PixelPreview({ image, silhouette = false, against = null, crop = null, label }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !image) return;
    const { size, palette, pixels } = image;
    const ctx = canvas.getContext("2d");
    canvas.width = canvas.height = crop?.span ?? size;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    pixels.forEach((value, index) => {
      const x = (index % size) - (crop?.x ?? 0);
      const y = Math.floor(index / size) - (crop?.y ?? 0);
      if (value >= 0) {
        // Pixels the comparison figure does not have are the ones this profile added.
        ctx.fillStyle = silhouette ? (against && against.pixels[index] < 0 ? "#c96f4a" : "#314c36") : palette[value];
        ctx.fillRect(x, y, 1, 1);
      } else if (silhouette && against && against.pixels[index] >= 0) {
        ctx.fillStyle = "#cfd8c4";
        ctx.fillRect(x, y, 1, 1);
      }
    });
  }, [image, silhouette, against, crop]);
  return <canvas ref={ref} width={PREVIEW_SIZE} height={PREVIEW_SIZE} role="img" aria-label={label} />;
}

function ProfileGroup({ title, help, profiles, active, images, baseline, crop, onPick, locked }) {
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
            <PixelPreview image={images[id]} against={baseline} crop={crop} silhouette label={`${profile.label} silhouette`} />
            {profile.label}
          </button>
        ))}
      </div>
      <p className="pg-small">{profiles[active]?.summary}</p>
    </div>
  );
}

// Previews are a dozen real renders, about 50 ms together. Waiting for a pause
// keeps slider drags responsive.
function useSettled(value) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}

// Silhouette pickers for the two profile controls and a before/after of what
// they currently change on the finished character.
export default function CharacterProfiles({ config, onChange }) {
  const deferred = useSettled(config);
  const locked = config.locked || [];
  const { genderPresentation, presentationStrength, bodyFrame } = config.params;
  const previews = useMemo(() => {
    const plain = (params) => previewImage(deferred, { ...PLAIN, ...params }, CARD_SIZE);
    // A weak setting would make every card look alike, so cards show at least 70%.
    const strength = Math.max(70, Number(deferred.params.presentationStrength) || 0);
    const collect = (profiles, params) =>
      Object.fromEntries(Object.keys(profiles).map((id) => [id, plain(params(id))]));
    const baseline = plain({ genderPresentation: "neutral", bodyFrame: "average" });
    const presentation = collect(PRESENTATION_PROFILES, (id) => ({ genderPresentation: id, presentationStrength: strength, bodyFrame: "average" }));
    const frame = collect(BODY_FRAME_PROFILES, (id) => ({ bodyFrame: id, genderPresentation: "neutral" }));
    return {
      baseline,
      presentation,
      frame,
      crop: sharedCrop([baseline, ...Object.values(presentation), ...Object.values(frame)]),
      before: previewImage(deferred, { genderPresentation: "neutral", bodyFrame: "average", animation: "none" }),
      after: previewImage(deferred, { animation: "none" }),
    };
  }, [deferred]);
  const changed = useMemo(() => {
    if (!previews.before || !previews.after) return 0;
    const color = (image, index) => (image.pixels[index] < 0 ? "" : image.palette[image.pixels[index]]);
    let count = 0;
    for (let index = 0; index < previews.before.pixels.length; index++)
      if (color(previews.before, index) !== color(previews.after, index)) count++;
    return count;
  }, [previews]);
  return (
    <div className="pg-profiles">
      <ProfileGroup
        title="Presentation"
        help={`${presentationStrength}% strength`}
        profiles={PRESENTATION_PROFILES}
        active={genderPresentation}
        images={previews.presentation}
        baseline={previews.baseline}
        crop={previews.crop}
        onPick={(id) => onChange("genderPresentation", id)}
        locked={locked.includes("genderPresentation")}
      />
      <ProfileGroup
        title="Body frame"
        help="Added on top of your sliders"
        profiles={BODY_FRAME_PROFILES}
        active={bodyFrame}
        images={previews.frame}
        baseline={previews.baseline}
        crop={previews.crop}
        onPick={(id) => onChange("bodyFrame", id)}
        locked={locked.includes("bodyFrame")}
      />
      <div className="pg-before-after">
        <figure>
          <PixelPreview image={previews.before} label="Character without presentation and body frame" />
          <figcaption>Without profiles</figcaption>
        </figure>
        <figure>
          <PixelPreview image={previews.after} label="Character with the current profiles" />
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
