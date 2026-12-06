/**
 * A map takes the keyboard when it is pressed (Leaflet's Keyboard handler focuses its container). Focusing scrolls
 * whatever scrolls around it to show it; Leaflet puts back the window's scroll but not a panel's. A map in a full
 * page that scrolls (Place it inside, with its form above the plan) moved up between the press and the click, and
 * the click was taken where the picture had moved from: ELI-NP's AB1 layout points were saved ~90 px too low.
 * Taking the focus without scrolling keeps the plan under the pointer.
 */
import L from "leaflet";

type KeyboardProto = { _focused?: boolean; _map: L.Map; _onMouseDown: () => void };

const keyboard = (L.Map as unknown as { Keyboard?: { prototype: KeyboardProto } }).Keyboard;
if (keyboard) {
  keyboard.prototype._onMouseDown = function (this: KeyboardProto) {
    if (this._focused) return;
    this._map.getContainer().focus({ preventScroll: true });
  };
}

export {};
