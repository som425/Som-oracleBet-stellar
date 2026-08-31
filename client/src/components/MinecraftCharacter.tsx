"use client";

/**
 * An animated Minecraft-style character (a chunky Steve-like block figure)
 * that walks across the width of the screen. Purely presentational — no
 * logic, safe to drop anywhere. The animation is driven entirely by the
 * `.mc-char*` classes defined in globals.css.
 */
export function MinecraftCharacter() {
  return (
    <div className="mc-char" aria-hidden="true">
      <div className="mc-char-inner">
        <div className="head">
          <div className="eye l">
            <div className="pupil" />
          </div>
          <div className="eye r">
            <div className="pupil" />
          </div>
        </div>
        <div className="arm l" />
        <div className="arm r" />
        <div className="body" />
        <div className="leg l" />
        <div className="leg r" />
        <div className="feet" />
      </div>
    </div>
  );
}
