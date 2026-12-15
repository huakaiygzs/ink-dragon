in vec2 vUT;
out vec4 fragColor;
uniform float uT;
uniform float uReveal;     // 0..1 ink reveal front from tail (u=0) to head (u=1); >1.05 means fully revealed
uniform float uGildFront;  // gold appears where u > uGildFront; 1.1 = none, -0.1 = all
uniform float uDissolve;   // 0..1 dissolve from head to tail
uniform float uScaleRows;  // number of scale rows along the body
uniform float uScaleCols;  // columns across
uniform float uSpireRows;  // number of dorsal spires along the body
uniform float uRidge;      // dorsal spire strength 0..1
uniform float uHalo;       // ink bleed halo strength
uniform float uAlpha;
uniform float uSeed;
uniform float uGloss;      // extra moving glints

vec3 goldColor(float shade, float spec, float tint) {
    vec3 dark = vec3(0.15, 0.085, 0.024);
    vec3 mid = vec3(0.62, 0.40, 0.11);
    vec3 hi = vec3(0.97, 0.79, 0.40);
    vec3 wh = vec3(1.0, 0.95, 0.82);
    vec3 c = mix(dark, mid, smoothstep(0.0, 0.55, shade));
    c = mix(c, hi, smoothstep(0.55, 0.95, shade));
    c = mix(c, wh, clamp(spec, 0.0, 1.0));
    return c * tint;
}

void main() {
    float u = clamp(vUT.x, 0.0, 1.0);
    float t = vUT.y;
    float at = abs(t);

    // shared masks
    float rn = fbm3(vec2(u * 36.0 + uSeed, t * 4.2));
    float keep = smoothstep(uReveal + 0.030, uReveal - 0.030, u + (rn - 0.5) * 0.030);
    float dn = fbm3(vec2(u * 74.0 - uT * 0.8 + uSeed, t * 5.0));
    float dn2 = fbm3(vec2(u * 120.0 - uT * 1.6 + uSeed, t * 8.0 + 2.0));
    float disEdge = (1.0 - uDissolve) * 1.10 - u + (dn - 0.5) * 0.09 + (dn2 - 0.5) * 0.06;
    float disKeep = smoothstep(0.0, 0.085, disEdge);
    float ember = smoothstep(0.0, 0.085, disEdge) * (1.0 - smoothstep(0.085, 0.24, disEdge)) * step(0.001, uDissolve);
    keep *= disKeep;
    if (keep <= 0.002) discard;

    float flowN = fbm3(vec2(u * uScaleRows * 0.38 - uT * 0.85 + uSeed, t * 1.9));
    float fineN = fbm3(vec2(u * uScaleRows * 2.4 - uT * 1.6 + 2.0, t * 4.2 + 3.0));
    float cellBase = hash21(floor(vec2(u * uSpireRows * 2.0, t * 9.0)) + uSeed * 9.1);
    float gildAll = smoothstep(uGildFront - 0.02, uGildFront + 0.02, u - cellBase * 0.055 + (rn - 0.5) * 0.03);

    vec3 inkBase = mix(vec3(0.022, 0.020, 0.019), vec3(0.125, 0.098, 0.066), 0.32 * flowN + 0.16);

    // ------------------------------------------------------------------ dorsal spires
    if (t > 1.0) {
        float tt = t - 1.0;
        float sp = u * uSpireRows + 0.16 * sin(uT * 2.3 + u * 16.0);
        float sf = fract(sp);
        float h = 0.64 * pow(1.0 - sf, 0.72) * (0.72 + 0.36 * sin(sp * 0.55 + uSeed * 2.0)) * (0.55 + 0.45 * uRidge);
        float hh = max(h, 0.02);
        float tip = clamp(tt / hh, 0.0, 1.0);
        float spike = smoothstep(hh + 0.022, hh - 0.018, tt) * smoothstep(0.0, 0.035, tt) * uRidge;
        // ink halo that softens the spaces around the spires
        float hn = fbm3(vec2(u * uScaleRows * 0.6 + uSeed, t * 3.0));
        float halo = smoothstep(1.52, 1.02, t) * 0.24 * (0.35 + 0.65 * hn) * uHalo * keep * uAlpha;
        if (spike > 0.003) {
            float cellR = hash21(vec2(floor(sp * 1.7), 3.1) + uSeed);
            float g = smoothstep(0.28, 0.82, tip) * smoothstep(uGildFront - 0.02, uGildFront + 0.02, u - cellR * 0.04);
            vec3 cInk = mix(inkBase * 0.62, vec3(0.16, 0.125, 0.085), 0.35 * tip + 0.2 * flowN);
            vec3 cGold = goldColor(0.35 + 0.62 * tip, 0.25 + 0.45 * smoothstep(0.72, 0.98, tip), 1.0);
            vec3 col = mix(cInk, cGold, g * 0.92);
            col *= 0.80 + 0.22 * fineN;
            col += vec3(0.30, 0.21, 0.07) * smoothstep(0.75, 0.98, tip) * g * uGloss * 0.6;
            fragColor = vec4(col, clamp(max(spike * keep * uAlpha, halo * (1.0 - spike)), 0.0, 1.0));
        } else {
            fragColor = vec4(vec3(0.07, 0.06, 0.05), halo);
        }
        return;
    }

    // ------------------------------------------------------------------ belly-side ink halo
    if (t < -1.0) {
        float hn = fbm3(vec2(u * uScaleRows * 0.55 + uSeed, t * 3.2 + 2.0));
        float haloA = smoothstep(-1.16, -1.0, t) * 0.48 * (0.30 + 0.70 * hn) * uHalo * keep * uAlpha;
        fragColor = vec4(mix(vec3(0.05, 0.044, 0.038), vec3(0.22, 0.17, 0.12), 0.4 * hn), clamp(haloA, 0.0, 1.0));
        return;
    }

    // ------------------------------------------------------------------ body geometry mask
    float en = fbm3(vec2(u * uScaleRows * 0.55 + 3.0, t * 3.2 - uT * 0.35));
    float bodyMask = smoothstep(1.02, 0.935, at + 0.04 * (en - 0.5));
    if (bodyMask <= 0.001) discard;

    // ------------------------------------------------------------------ cylindrical ink base
    float cyl = sqrt(max(0.0, 1.0 - 0.72 * t * t));
    float sheenM = (t - 0.16) * 2.25;
    float sheen = exp(-sheenM * sheenM) * (0.55 + 0.45 * flowN);
    vec3 ink = inkBase;
    ink += vec3(0.085, 0.064, 0.038) * sheen * 0.65 * (0.35 + 0.65 * cyl);
    ink *= 0.82 + 0.34 * fineN;
    // flowing elongated ink striations along the body
    float streak = fbm3(vec2(u * uScaleRows * 1.1 - uT * 2.6, t * 9.0 + 5.0));
    ink *= 0.88 + 0.24 * smoothstep(0.35, 0.7, streak);

    // ------------------------------------------------------------------ overlapping scalloped scales
    float sx = u * uScaleRows + 0.32 * sin(t * 4.4 + uT * 0.35 + uSeed);
    float sy = (t - 0.06) * uScaleCols + 0.22 * sin(u * uScaleRows * 0.17 + uSeed * 2.0 + uT * 0.45);
    float off = (mod(floor(sx), 2.0) < 0.5) ? 0.0 : 0.5;
    vec2 gg = vec2(sy + off, sx);
    float fx = fract(gg.x) - 0.5;
    float fy = fract(gg.y);
    float bnd = 0.12 + 0.58 * pow(abs(fx) * 2.0, 1.55);
    float rel = fy - bnd;
    vec2 cell = floor(gg) + ((rel < 0.0) ? vec2(0.0, -1.0) : vec2(0.0));
    float arc = smoothstep(0.105, 0.0, abs(rel));
    float cellR = hash21(cell + uSeed * 17.3);
    float cellR2 = hash21(cell * 1.37 + 4.1 + uSeed);
    float sideN = 2.0 * fx;
    float plate = smoothstep(0.0, 0.74, rel);
    float diff = clamp(0.40 + 0.58 * plate + 0.16 * (-sideN) * (0.35 + 0.65 * plate), 0.0, 1.0);
    float spec = pow(clamp(1.0 - abs(sideN + 0.32) * 1.65, 0.0, 1.0), 6.0) * smoothstep(0.10, 0.78, rel);
    float glintWave = pow(0.5 + 0.5 * sin(sx * 0.50 + t * 1.8 - uT * 5.2 + cellR * 23.0 + uSeed * 3.0), 10.0);
    float gold = smoothstep(uGildFront - 0.02, uGildFront + 0.02, u - cellR2 * 0.065 + (fineN - 0.5) * 0.03);
    // embossed ink scales before gilding
    vec3 sInk = ink * (0.62 + 0.64 * diff);
    sInk *= 1.0 - 0.58 * arc;
    sInk += vec3(0.085, 0.068, 0.046) * spec * (1.0 - arc);
    sInk += vec3(0.30, 0.21, 0.085) * glintWave * 0.45 * uGloss * (1.0 - arc);
    // golden scales
    float gShade = diff * (0.98 - 0.16 * arc);
    float gSpec = spec * (1.0 - 0.55 * arc) + glintWave * (0.28 + 0.50 * uGloss) * (1.0 - 0.4 * arc);
    vec3 sGold = goldColor(gShade, gSpec, 1.0);
    sGold *= 0.82 + 0.25 * cellR + 0.12 * (flowN - 0.5) + 0.06 * sin(sx * 0.23 + uSeed * 1.7);
    // fine hammered micro-texture on each scale
    float micro = vnoise(vec2(fx * 11.0 + cellR * 40.0, rel * 9.0 + sx * 2.0));
    sGold *= 0.90 + 0.16 * micro;
    // crisp specular glint sweeping along the body
    float sweep = pow(max(0.0, 1.0 - abs(u * 3.0 - (uT * 0.8 + uSeed) - 0.1) * 2.2), 3.0);
    sGold += vec3(0.24, 0.18, 0.07) * sweep * (spec * 0.6 + 0.25 * plate) * (1.0 - arc);
    // the curved groove between overlapping scales stays dark ink
    sGold = mix(sGold, ink * 0.58, arc * 0.72);
    vec3 scaleCol = mix(sInk, sGold, gold);
    // enhance gilding transition: a thin bright frontier
    float frontier = smoothstep(0.10, 0.0, abs((u - cellR2 * 0.065) - uGildFront));
    scaleCol += vec3(0.40, 0.28, 0.10) * frontier * (0.25 + 0.75 * spec) * uGloss * (1.0 - arc);

    // ------------------------------------------------------------------ golden belly plates
    float bp = fract(u * uScaleRows * 1.42 + 0.035 * sin(t * 3.0) + 0.10);
    float bgroove = smoothstep(0.16, 0.0, min(bp, 1.0 - bp));
    float goldB = smoothstep(uGildFront - 0.025, uGildFront + 0.025, u);
    vec3 bellyInk = mix(ink * 0.80, vec3(0.20, 0.16, 0.105), 0.20 + 0.35 * bp);
    vec3 bellyGold = goldColor(0.50 + 0.36 * bp + 0.12 * cyl, (1.0 - bgroove) * 0.34 + 0.32 * pow(bp, 3.0), 1.0) * 0.95;
    bellyGold *= 0.88 + 0.16 * vnoise(vec2(u * 120.0, t * 12.0));
    bellyGold += vec3(0.20, 0.15, 0.055) * pow(bp, 6.0) * uGloss;
    vec3 bellyCol = mix(bellyInk, bellyGold, goldB);
    bellyCol *= 1.0 - 0.78 * bgroove;
    bellyCol *= 0.66 + 0.34 * smoothstep(-1.0, -0.50, t);
    bellyCol *= 0.86 + 0.20 * flowN;

    // ------------------------------------------------------------------ dorsal crest root
    float csp = u * uSpireRows;
    float csf = fract(csp);
    float crestShade = 0.35 + 0.45 * (1.0 - csf);
    vec3 crestCol = mix(ink * 1.15, goldColor(crestShade, 0.25 * (1.0 - csf) + 0.15, 0.95), gildAll * 0.82);
    crestCol *= 0.72 + 0.42 * (1.0 - csf);

    // ------------------------------------------------------------------ zones
    float scaleZone = smoothstep(-0.56, -0.40, t) * (1.0 - smoothstep(0.80, 0.91, t));
    float bellyZone = 1.0 - smoothstep(-0.60, -0.44, t);
    float crestZone = smoothstep(0.80, 0.91, t);
    vec3 col = mix(ink, scaleCol, scaleZone);
    col = mix(col, bellyCol, bellyZone);
    col = mix(col, crestCol, crestZone);

    // silhouette falloff for round volume
    col *= 0.60 + 0.40 * smoothstep(1.0, 0.52, at);
    // subtle wet edge ink pooling
    float wet = smoothstep(0.86, 0.99, at) * 0.22;
    col = mix(col, vec3(0.035, 0.030, 0.026), wet * (1.0 - 0.5 * scaleZone));
    // molten ember edge where the body is dissolving into ink and gold dust
    col += vec3(0.55, 0.36, 0.10) * ember * 0.85;

    float alpha = bodyMask * keep * uAlpha;
    // soft ink bleed along silhouette
    float haloIn = smoothstep(1.0, 0.86, at) * 0.0;
    fragColor = vec4(col, clamp(alpha + haloIn, 0.0, 1.0));
}
