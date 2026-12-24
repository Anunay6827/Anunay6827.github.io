import { prefersCalm } from "../mode.js";

/** Looping background; a still frame for people who prefer less motion. */
export default function Backdrop({ src, poster, className }) {
  return <video className={className} src={prefersCalm() ? undefined : src} poster={poster} autoPlay loop muted playsInline aria-hidden="true" />;
}
