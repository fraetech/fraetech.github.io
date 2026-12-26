// popupGenerator.js — façade de compatibilité : dataStore.js n'a pas à changer.
// Le rendu vit désormais dans shared/popup.js, les données dans adapters/hebdo.js.
import { renderPopup } from '../shared/popup.js';
import { hebdoModel, hebdoAzimuthOverlay } from './adapter.js';

export class PopupGenerator {
  static generate(actionsData, lat, lon) {
    if (!actionsData || actionsData.length === 0) return '';
    return renderPopup(hebdoModel(actionsData, lat, lon), { share: true });
  }

  static generateAzimuthOverlay(actionsData) {
    return hebdoAzimuthOverlay(actionsData);
  }
}
