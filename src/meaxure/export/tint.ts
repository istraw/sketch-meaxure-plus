// Copyright 2020 Jebbs. All rights reserved.
// Use of this source code is governed by the MIT
// license that can be found in the LICENSE file.

import { SMColor, SMGradient } from "../interfaces";
import { sketch } from "../../sketch";
import { logger } from "../common/logger";
import { LayerData } from "../interfaces";
import { parseColor } from "../helpers/styles";
import { LayerPlaceholder } from "./layers";
import { callNative } from "../../sketch/compat";


export interface TintInfo {
    color: string;
    stopLayerID: string;
}

let tintStack: TintInfo[] = [];

export function clearTintStack(): void {
    tintStack = [];
}
export function pushTintStack(tint: TintInfo): void {
    tintStack.push(tint);
}
export function updateTintStackBeforeLayer(layer: Layer) {
    if (!tintStack.length) return;
    // check if tints still applies
    // remove tint from stack if meet stop layer
    while (true) {
        // pop all stopped tint stops from stack
        if (!tintStack.length) return;
        let tint = tintStack[tintStack.length - 1];
        if (layer.id !== tint.stopLayerID) return;
        tintStack.pop();
    }
}
export function applyTint(layer: Layer, layerData: LayerData) {
    // If no active tints, nothing to do
    if (!tintStack.length) return;
    if (layer.type == sketch.Types.Group) return;
    // the first tint of the stack applied to current layer
    // logger.debug(`${layer.name} has tint from ${tintStack.reduce((p, c) => p += c.name + ',', '')}`)
    let tint = tintStack[0];
    // apply tint to fills and text color
    if (layerData.fills) layerData.fills.forEach(
        fill => {
            if (fill.fillType == sketch.Style.FillType.Color) {
                fill.color = applyTintToSMColor(fill.color, tint.color);
                return;
            } else if (fill.fillType == sketch.Style.FillType.Gradient) {
                fill.gradient = applyTintToSMGradient(fill.gradient, tint.color);
                return;
            }
        }
    );
    if (layerData.color) layerData.color = applyTintToSMColor(layerData.color, tint.color)
}
export function applyTintToSMColor(color: SMColor, tintColor: string): SMColor {
    if (!color) return color;
    // logger.debug(`current: ${color}, tint: ${tintColor}`);
    let tintAlpha = parseInt(tintColor.substr(7, 2), 16);
    let alpha = Math.round(color.alpha * tintAlpha / 255);
    // logger.debug(`new alpha: ${alpha.toString(16)}, ${alpha / 255 * 100}%`);
    let appliedColor = `${tintColor.substr(0, 7)}${alpha.toString(16)}`;
    color = parseColor(appliedColor);
    // logger.debug(`applied: ${color["rgba-hex"]}`);
    return color;
}
export function applyTintToSMGradient(gradient: SMGradient, tintColor: string): SMGradient {
    if (!gradient) return gradient;
    gradient.colorStops.forEach(stop => {
        stop.color = applyTintToSMColor(stop.color, tintColor);
    })
    return gradient;
}

export function getTintInfo(layer: Layer): LayerPlaceholder {
    if (layer.type !== sketch.Types.Group) return null;
    let fill = getTintFill(layer.style);
    if (!fill) return null;
    let tint = <TintInfo>{ color: fill.color, stopLayerID: layer.id };
    return LayerPlaceholder.fromTint(tint);
}

export function getTintFill(style: Style): Fill | undefined {
    if (!style) return undefined;
    // Modern Sketch separates container backgrounds (fills) from tints.
    // An absent tint must not fall back to a white container background.
    if ('tint' in style) {
        let tint = (style as any).tint as Fill;
        return tint && tint.enabled ? tint : undefined;
    }
    // Older SDKs expose group tints through fills. New native models use
    // layering type 1 for tints and type 0 for ordinary backgrounds.
    return (style.fills || []).find(fill => {
        if (!fill.enabled) return false;
        let layeringType = callNative<number>(fill.sketchObject, 'layeringType', undefined);
        return layeringType === undefined || layeringType === 1;
    });
}
