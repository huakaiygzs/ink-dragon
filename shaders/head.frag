in vec2 vQ;
out vec4 fragColor;
uniform float uT;
uniform float uJaw;   // 0..1
uniform float uEye;   // 0..1 golden eye glow
uniform float uGild;  // 0..1 gold vs ink
uniform float uAlpha; // master opacity
uniform float uAA;    // local units per pixel
uniform float uMode;  // 0 = frontal hero, 1 = profile

void put(inout vec3 C, inout float A, float alpha, vec3 col) {
    alpha = clamp(alpha, 0.0, 1.0);
    C = col * alpha + C * (1.0 - alpha);
    A = alpha + A * (1.0 - alpha);
}

vec3 goldM(float shade, float spec) {
    vec3 dark = vec3(0.14, 0.080, 0.022);
    vec3 mid = vec3(0.60, 0.385, 0.105);
    vec3 hi = vec3(0.96, 0.775, 0.39);
    vec3 wh = vec3(1.0, 0.955, 0.82);
    vec3 c = mix(dark, mid, smoothstep(0.0, 0.55, shade));
    c = mix(c, hi, smoothstep(0.55, 0.95, shade));
    c = mix(c, wh, clamp(spec, 0.0, 1.0));
    return c;
}

float chain4(vec2 p, vec2 a, vec2 b, vec2 c, vec2 d, float r0, float r1) {
    float x0 = sdCapsule(p, a, b, r0, mix(r0, r1, 0.33));
    float x1 = sdCapsule(p, b, c, mix(r0, r1, 0.33), mix(r0, r1, 0.67));
    float x2 = sdCapsule(p, c, d, mix(r0, r1, 0.67), r1);
    return min(x0, min(x1, x2));
}

float chain5(vec2 p, vec2 a, vec2 b, vec2 c, vec2 d, vec2 e, float r0, float r1) {
    float x0 = sdCapsule(p, a, b, r0, mix(r0, r1, 0.25));
    float x1 = sdCapsule(p, b, c, mix(r0, r1, 0.25), mix(r0, r1, 0.5));
    float x2 = sdCapsule(p, c, d, mix(r0, r1, 0.5), mix(r0, r1, 0.75));
    float x3 = sdCapsule(p, d, e, mix(r0, r1, 0.75), r1);
    return min(min(x0, x1), min(x2, x3));
}

vec2 bez(vec2 a, vec2 b, vec2 c, vec2 d, float t) {
    float u = 1.0 - t;
    return u * u * u * a + 3.0 * u * u * t * b + 3.0 * u * t * t * c + t * t * t * d;
}

float bezSDF(vec2 p, vec2 a, vec2 b, vec2 c, vec2 d, float r0, float r1) {
    float outD = 1e5;
    vec2 prev = a;
    for (int i = 1; i <= 7; i++) {
        float t = float(i) / 7.0;
        vec2 cur = bez(a, b, c, d, t);
        float ra = mix(r0, r1, float(i - 1) / 7.0);
        float rb = mix(r0, r1, t);
        outD = min(outD, sdCapsule(p, prev, cur, ra, rb));
        prev = cur;
    }
    return outD;
}

float bezSDF4(vec2 p, vec2 a, vec2 b, vec2 c, vec2 d, float r0, float r1) {
    float outD = 1e5;
    vec2 prev = a;
    for (int i = 1; i <= 4; i++) {
        float t = float(i) / 4.0;
        vec2 cur = bez(a, b, c, d, t);
        float ra = mix(r0, r1, float(i - 1) / 4.0);
        float rb = mix(r0, r1, t);
        outD = min(outD, sdCapsule(p, prev, cur, ra, rb));
        prev = cur;
    }
    return outD;
}

void drawGoldChain(inout vec3 C, inout float A, vec2 q, vec2 a, vec2 b, vec2 c, vec2 d,
                   float r0, float r1, float gild, float aa, float seed, float glow) {
    float dist = chain4(q, a, b, c, d, r0, r1);
    if (dist > aa * 8.0 + 0.03) return;
    float fill = smoothstep(aa * 1.6, -aa * 1.6, dist);
    float core = smoothstep(0.0, -r0 * 0.74, dist);
    float n = vnoise(q * 19.0 + seed);
    float n2 = fbm2(q * 3.0 + seed);
    float lum = 0.34 + 0.48 * core + 0.15 * (n - 0.5) + 0.09 * (n2 - 0.5);
    float spec = core * core * core * (0.35 + 0.55 * n);
    // fine ridges across the horn/whisker root
    float ridge = 0.94 + 0.06 * sin(q.x * 46.0 + q.y * 37.0 + seed * 5.0);
    vec3 g = goldM(lum * ridge, spec);
    vec3 ink = mix(vec3(0.028, 0.025, 0.023), vec3(0.16, 0.125, 0.085), 0.20 + 0.55 * core);
    ink *= 0.82 + 0.32 * n2;
    vec3 col = mix(ink, g, clamp(gild, 0.0, 1.0));
    col *= 0.60 + 0.42 * smoothstep(0.0, 0.55, core);
    col += vec3(0.20, 0.135, 0.04) * glow * gild * spec;
    put(C, A, fill, col);
}

void drawWhiskerB(inout vec3 C, inout float A, vec2 q, vec2 a, vec2 b, vec2 c, vec2 d,
                  float r0, float r1, float gild, float aa, float seed) {
    float dist = bezSDF(q, a, b, c, d, r0, r1);
    if (dist > aa * 8.0 + 0.03) return;
    float fill = smoothstep(aa * 1.5, -aa * 1.5, dist);
    float core = smoothstep(0.0, -r0 * 0.7, dist);
    float n = fbm2(vec2(seed + q.x * 3.4, q.y * 3.8 + seed));
    vec3 ivory = mix(vec3(0.52, 0.44, 0.28), vec3(0.985, 0.94, 0.80), clamp(0.35 + 0.55 * core + 0.15 * (n - 0.5), 0.0, 1.0));
    vec3 gold = goldM(0.50 + 0.42 * core + 0.12 * (n - 0.5), core * core * 0.55);
    vec3 inkC = mix(vec3(0.035, 0.032, 0.030), vec3(0.17, 0.135, 0.085), 0.30 + 0.45 * core);
    vec3 col = mix(inkC, mix(ivory, gold, clamp(gild, 0.0, 1.0) * 0.88 + 0.12), clamp(gild, 0.0, 1.0) * smoothstep(0.0, 0.35, core + 0.22));
    col *= 0.76 + 0.32 * core;
    col += vec3(0.22, 0.16, 0.06) * core * core * 0.30 * gild;
    put(C, A, fill * 0.97, col);
}

void drawLock(inout vec3 C, inout float A, vec2 q, vec2 a, vec2 b, vec2 c, vec2 d,
              float r0, float r1, vec3 inkCol, vec3 gCol, float goldAmt, float aa, float seed) {
    float dist = bezSDF4(q, a, b, c, d, r0, r1);
    if (dist > aa * 6.0 + 0.02) return;
    float fill = smoothstep(aa * 1.5, -aa * 1.5, dist);
    float n1 = fbm2(vec2(seed + q.x * 3.6, q.y * 4.4 + seed * 1.3));
    float n2 = vnoise(vec2((q.x + q.y) * 19.0 + seed, (q.x - q.y) * 8.0 + 3.0));
    float core = smoothstep(0.0, -r0 * 0.68, dist);
    vec3 col = mix(inkCol * 1.30, inkCol * 0.52, core);
    col += vec3(0.070, 0.054, 0.036) * core * core;
    col = mix(col, gCol, clamp(goldAmt, 0.0, 1.0) * smoothstep(0.55, 0.98, core * 0.66 + 0.34 * n1));
    float al = fill * (0.72 + 0.28 * n1) * (0.80 + 0.20 * smoothstep(0.25, 0.72, n2));
    al *= 1.0 - 0.22 * (1.0 - smoothstep(0.30, 0.85, n1)) * (1.0 - core);
    put(C, A, al, col);
}

// fine golden/ink armour scales; edgeOut 0 at scale centre, 1 in the dark gaps
vec3 armorColor(vec2 q, float gild, float sc, float seed, out float edgeOut) {
    vec2 gu = q * vec2(11.2, 12.2) * sc + seed;
    float row = floor(gu.y);
    gu.x += mod(row, 2.0) * 0.5;
    vec2 cell = floor(gu);
    vec2 f = fract(gu) - 0.5;
    float rr = length(vec2(f.x, f.y + 0.15));
    float edge = smoothstep(0.44, 0.66, rr);
    edgeOut = edge;
    vec2 ln = normalize(vec2(f.x, f.y + 0.12) + vec2(1e-5));
    float diff = 0.55 + 0.45 * clamp(dot(ln, normalize(vec2(-0.5, 0.8))), -1.0, 1.0);
    float spec = pow(clamp(dot(ln, normalize(vec2(-0.3, 0.95))), 0.0, 1.0), 9.0);
    float cr = hash21(cell + seed * 5.7);
    vec3 gold = goldM(diff * (1.0 - 0.32 * edge), spec * (1.0 - 0.84 * edge) + 0.12 * cr);
    gold *= 0.86 + 0.22 * cr + 0.08 * vnoise(q * 17.0 + seed);
    vec3 ink = mix(vec3(0.022, 0.020, 0.019), vec3(0.115, 0.088, 0.060), 0.22 + 0.34 * diff);
    ink *= 1.0 - 0.46 * edge;
    ink += vec3(0.055, 0.044, 0.030) * spec * (1.0 - edge);
    vec3 col = mix(ink, gold, clamp(gild, 0.0, 1.0) * 0.90);
    col = mix(col, ink * 0.62, edge * 0.40);
    return col;
}

void drawTooth(inout vec3 C, inout float A, vec2 q, vec2 a, vec2 b, float r0, float r1, float alpha, float aa, float bend) {
    vec2 mid = (a + b) * 0.5 + vec2(bend, 0.0);
    float dist = chain4(q, a, a + (mid - a) * 0.6, mid, b, r0, r1);
    if (dist > aa * 5.0 || alpha < 0.01) return;
    float fill = smoothstep(aa * 1.3, -aa * 1.3, dist);
    vec2 ab = b - a;
    float t = clamp(dot(q - a, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
    vec3 ivory = mix(vec3(0.56, 0.48, 0.34), vec3(0.985, 0.945, 0.83), smoothstep(0.05, 0.66, t));
    float sheen = smoothstep(0.0, 1.0, clamp(-dist / max(r0, 0.004), 0.0, 1.0));
    ivory = mix(ivory, vec3(1.0, 0.985, 0.93), smoothstep(0.55, 0.95, sheen) * 0.55);
    put(C, A, fill * alpha, ivory);
    float edge = smoothstep(aa * 2.8, aa * 0.4, abs(dist + 0.0015));
    put(C, A, edge * 0.40 * alpha, vec3(0.085, 0.065, 0.045));
}

// soft ink cloud for the mane volume
void drawManeCloud(inout vec3 C, inout float A, vec2 q, float dist, vec3 inkCol, float aa, float seed, float strength) {
    if (dist > aa * 2.0 + 0.06) return;
    float n = fbm3(q * 4.2 + seed);
    float fill = smoothstep(aa * 2.0, -0.045, dist + 0.06 * (n - 0.5));
    float wisps = smoothstep(0.30, 0.72, fbm3(vec2(q.x * 7.0 + seed, q.y * 11.0 - seed)));
    vec3 col = mix(inkCol * 0.72, inkCol * 1.35, 0.35 + 0.45 * n);
    put(C, A, fill * strength * (0.72 + 0.28 * wisps), col);
}

// ===========================================================================
// FRONTAL HERO DRAGON HEAD
// ===========================================================================
vec4 headFront(vec2 q) {
    float T = uT;
    float jaw = clamp(uJaw, 0.0, 1.0);
    float eye = clamp(uEye, 0.0, 1.0);
    float gild = clamp(uGild, 0.0, 1.0);
    float aa = uAA;
    vec3 C = vec3(0.0); float A = 0.0;
    vec3 inkCol = vec3(0.034, 0.031, 0.029);
    vec3 gGold = goldM(0.76, 0.28);

    // gentle ink aura + restrained warm fire behind the head
    float dAura = sdEllipse(q - vec2(0.0, 0.04), vec2(0.84, 0.98));
    C += vec3(0.045, 0.038, 0.032) * exp(-max(dAura, 0.0) * 3.4) * 0.50;
    vec2 gq = q * vec2(1.0, 0.92) - vec2(0.0, 0.10);
    C += vec3(0.30, 0.20, 0.075) * exp(-dot(gq, gq) * 1.55) * (0.05 + 0.22 * eye + 0.08 * jaw);

    // ---------------- mane volume behind the head ----------------
    {
        vec2 m = abs(q) - vec2(0.0, 0.18);
        // symmetric cloud built from mirrored ellipses
        float dm = sdEllipse(vec2(m.x - 0.48, q.y - 0.28), vec2(0.24, 0.24));
        dm = smin(dm, sdEllipse(vec2(m.x - 0.63, q.y - 0.05), vec2(0.23, 0.25)), 0.10);
        dm = smin(dm, sdEllipse(vec2(m.x - 0.65, q.y + 0.23), vec2(0.21, 0.24)), 0.10);
        dm = smin(dm, sdEllipse(vec2(m.x - 0.55, q.y + 0.48), vec2(0.21, 0.17)), 0.10);
        dm = smin(dm, sdEllipse(vec2(m.x - 0.46, q.y - 0.43), vec2(0.21, 0.19)), 0.10);
        drawManeCloud(C, A, q, dm, inkCol, aa, 2.4, 0.93);
    }

    // ---------------- upper mane wisps streaming back behind the antlers ----------------
    {
        const vec2 T0[3] = vec2[3](vec2(0.26, 0.46), vec2(0.44, 0.44), vec2(0.36, 0.34));
        const vec2 T1[3] = vec2[3](vec2(0.48, 0.66), vec2(0.68, 0.58), vec2(0.60, 0.42));
        const vec2 T2[3] = vec2[3](vec2(0.70, 0.78), vec2(0.90, 0.62), vec2(0.82, 0.34));
        const vec2 T3[3] = vec2[3](vec2(0.88, 0.76), vec2(1.05, 0.52), vec2(0.97, 0.16));
        for (int i = 2; i >= 0; i--) {
            float fi = float(i);
            float sw1 = sin(T * 2.6 + fi * 1.2 + 0.5);
            float sw2 = sin(T * 3.5 + fi * 0.9 + 1.3);
            for (int k = 0; k < 2; k++) {
                float s = (k == 0) ? -1.0 : 1.0;
                vec2 a = vec2(s * T0[i].x, T0[i].y);
                vec2 b = vec2(s * (T1[i].x + 0.015 * sw2), T1[i].y + 0.020 * sw1);
                vec2 c = vec2(s * (T2[i].x + 0.028 * sw2), T2[i].y + 0.036 * sw1);
                vec2 d = vec2(s * (T3[i].x + 0.040 * sw1 + 0.018 * sw2), T3[i].y + 0.060 * sw1 + 0.025 * sin(T * 4.0 + fi * 2.0));
                drawLock(C, A, q, a, b, c, d, 0.078 - 0.012 * fi, 0.010, inkCol, gGold, gild * (0.34 - 0.05 * fi), aa, 8.0 + fi * 2.1 + s * 1.7);
            }
        }
    }

    // ---------------- waterfall mane cascading down both sides of the face ----------------
    {
        const vec2 C0[5] = vec2[5](vec2(0.40, 0.34), vec2(0.50, 0.24), vec2(0.56, 0.12), vec2(0.56, 0.00), vec2(0.48, -0.10));
        const vec2 C1[5] = vec2[5](vec2(0.64, 0.28), vec2(0.76, 0.16), vec2(0.84, 0.00), vec2(0.82, -0.15), vec2(0.72, -0.28));
        const vec2 C2[5] = vec2[5](vec2(0.78, 0.08), vec2(0.92, -0.10), vec2(0.98, -0.28), vec2(0.92, -0.46), vec2(0.80, -0.60));
        const vec2 C3[5] = vec2[5](vec2(0.80, -0.24), vec2(0.90, -0.46), vec2(0.86, -0.66), vec2(0.76, -0.82), vec2(0.62, -0.92));
        for (int i = 4; i >= 0; i--) {
            float fi = float(i);
            float sw1 = sin(T * 2.8 + fi * 1.15 + 0.3);
            float sw2 = sin(T * 3.7 + fi * 0.80 + 1.4);
            for (int k = 0; k < 2; k++) {
                float s = (k == 0) ? -1.0 : 1.0;
                vec2 a = vec2(s * C0[i].x, C0[i].y);
                vec2 b = vec2(s * (C1[i].x + 0.020 * sw2), C1[i].y + 0.018 * sw1);
                vec2 c = vec2(s * (C2[i].x + 0.030 * sw2), C2[i].y + 0.036 * sw1);
                vec2 d = vec2(s * (C3[i].x + 0.045 * sw1 + 0.020 * sw2), C3[i].y + 0.052 * sw1 + 0.022 * sin(T * 4.2 + fi * 1.9));
                drawLock(C, A, q, a, b, c, d, 0.076 - 0.006 * fi, 0.009, inkCol, gGold, gild * (0.34 - 0.03 * fi), aa, 18.0 + fi * 2.1 + s * 1.7);
            }
        }
    }

    // ---------------- golden antlers (deer-like, bold, two tines) ----------------
    for (int k = 0; k < 2; k++) {
        float s = (k == 0) ? -1.0 : 1.0;
        vec2 h0 = vec2(s * 0.20, 0.44), h1 = vec2(s * 0.33, 0.68), h2 = vec2(s * 0.44, 0.88), h3 = vec2(s * 0.58, 1.04);
        drawGoldChain(C, A, q, h0, h1, h2, h3, 0.100, 0.020, gild, aa, 1.3 + k * 2.0, 0.16);
        drawGoldChain(C, A, q, h1, vec2(s * 0.52, 0.775), vec2(s * 0.65, 0.91), vec2(s * 0.63, 1.02), 0.052, 0.012, gild, aa, 4.1 + k, 0.10);
        drawGoldChain(C, A, q, h2, vec2(s * 0.36, 0.985), vec2(s * 0.29, 1.055), vec2(s * 0.255, 1.09), 0.042, 0.010, gild, aa, 7.7 + k, 0.07);
        // antler burr ridge at the root
        drawGoldChain(C, A, q, vec2(s * 0.19, 0.43), vec2(s * 0.23, 0.46), vec2(s * 0.27, 0.50), vec2(s * 0.28, 0.54), 0.104, 0.080, gild, aa, 9.2 + k, 0.03);
    }

    // ---------------- ears ----------------
    for (int k = 0; k < 2; k++) {
        float s = (k == 0) ? -1.0 : 1.0;
        vec2 eq = rot(-s * 0.80) * (q - vec2(s * 0.57, 0.29));
        float dEar = sdEllipse(eq, vec2(0.115, 0.052));
        if (dEar < aa * 2.0) {
            vec3 ec = mix(mix(inkCol, vec3(0.15, 0.115, 0.075), 0.5), goldM(0.66, 0.20), gild * 0.58);
            put(C, A, smoothstep(aa * 1.4, -aa * 1.4, dEar), ec);
            float dIn = sdEllipse(eq - vec2(0.022, 0.0), vec2(0.068, 0.024));
            put(C, A, smoothstep(aa * 1.2, -aa * 1.2, dIn) * 0.72, vec3(0.028, 0.024, 0.022));
        }
    }

    // ---------------- head mass ----------------
    float dHead = sdEllipse(q - vec2(0.0, 0.24), vec2(0.455, 0.285));
    dHead = smin(dHead, sdEllipse(q - vec2(0.0, 0.39), vec2(0.29, 0.16)), 0.10);
    dHead = smin(dHead, sdEllipse(q - vec2(-0.385, 0.06), vec2(0.255, 0.235)), 0.09);
    dHead = smin(dHead, sdEllipse(q - vec2(0.385, 0.06), vec2(0.255, 0.235)), 0.09);
    dHead = smin(dHead, sdRoundBox(q - vec2(0.0, -0.065), vec2(0.25, 0.24), 0.12), 0.09);
    dHead = smin(dHead, sdEllipse(q - vec2(0.0, -0.265), vec2(0.305, 0.205)), 0.08);
    // flared upper lips
    dHead = smin(dHead, sdEllipse(rot(-0.36) * (q - vec2(-0.285, -0.245)), vec2(0.25, 0.12)), 0.07);
    dHead = smin(dHead, sdEllipse(rot(0.36) * (q - vec2(0.285, -0.245)), vec2(0.25, 0.12)), 0.07);
    if (dHead < aa * 2.5) {
        float fillH = smoothstep(aa * 1.5, -aa * 1.5, dHead);
        float goldZone = smoothstep(0.20, 0.62, abs(q.x) * 0.95 + q.y * 0.36 - 0.02 + 0.11 * (fbm3(q * 5.0 + 3.0) - 0.5) * 2.0);
        float sxm = q.x / 0.13;
        float stripe = exp(-sxm * sxm) * smoothstep(0.42, 0.02, q.y);
        float gAmt = gild * goldZone * (1.0 - 0.72 * stripe) * 0.86;
        float eo;
        vec3 acol = armorColor(q, gAmt, 1.28, 2.3, eo);
        acol *= 0.76 + 0.32 * smoothstep(-0.44, 0.24, q.y);
        put(C, A, fillH, acol);
        // snout wrinkles
        float wrCoord = (q.y + 0.15 * abs(q.x) + 0.018 * cos(q.x * 15.0) + 0.025) / 0.066;
        float wl = 1.0 - smoothstep(0.0, 0.08, min(fract(wrCoord), 1.0 - fract(wrCoord)));
        float wmask = smoothstep(0.24, 0.16, abs(q.x)) * smoothstep(-0.03, -0.09, q.y) * smoothstep(-0.29, -0.19, q.y);
        put(C, A, fillH * wl * wmask * 0.46, vec3(0.018, 0.016, 0.015));
        // sculpted brow ridges sweeping down toward the bridge (fierce focus)
        float rx1 = abs(q.x) - 0.11 - 0.42 * smoothstep(0.16, 0.44, q.y);
        float ridgeL = exp(-(rx1 / 0.050) * (rx1 / 0.050)) * smoothstep(0.10, 0.24, q.y) * smoothstep(0.52, 0.38, q.y);
        put(C, A, fillH * ridgeL * 0.30, vec3(0.017, 0.015, 0.014));
        // dark central crest line from brow to nose
        float sx2 = q.x / 0.040;
        float crest = exp(-sx2 * sx2) * smoothstep(0.36, 0.28, q.y) * smoothstep(-0.14, 0.02, q.y);
        put(C, A, fillH * crest * 0.30, vec3(0.016, 0.014, 0.013));
    }

    // small cinnabar flame mark on the forehead
    {
        vec2 sg = q - vec2(0.0, 0.335);
        float dSg = sdEllipse(sg, vec2(0.022, 0.052));
        float dW1 = sdCapsule(sg, vec2(-0.020, 0.012), vec2(-0.058, 0.052), 0.014, 0.004);
        float dW2 = sdCapsule(sg, vec2(0.020, 0.012), vec2(0.058, 0.052), 0.014, 0.004);
        float fillS = max(smoothstep(aa * 1.4, -aa * 1.4, min(dSg, min(dW1, dW2))), 0.0);
        float pulse = 0.75 + 0.25 * sin(T * 3.1);
        vec3 sc = mix(vec3(0.52, 0.09, 0.05), vec3(1.0, 0.52, 0.18), 0.18 + 0.48 * eye + 0.20 * pulse);
        put(C, A, fillS, sc);
        C += vec3(0.9, 0.30, 0.09) * exp(-length(sg * vec2(1.0, 0.7)) * 11.0) * (0.08 + 0.22 * eye) * gild;
    }

    // ---------------- roaring maw ----------------
    float mawRx = 0.295 + 0.090 * jaw;
    float mawRy = 0.048 + 0.305 * jaw;
    vec2 mawC = vec2(0.0, -0.345 - 0.245 * jaw);
    float dMaw = sdEllipse(q - mawC, vec2(mawRx, mawRy));
    if (jaw > 0.02 && dMaw < aa * 2.0) {
        float fillM = smoothstep(aa * 1.5, -aa * 1.5, dMaw);
        vec2 mr = (q - mawC) / vec2(mawRx, mawRy);
        float rad = length(mr * vec2(1.0, 0.9));
        vec3 mc = mix(vec3(0.045, 0.015, 0.015), vec3(0.40, 0.055, 0.030), smoothstep(0.98, 0.15, rad));
        vec2 th = mr + vec2(0.0, 0.08);
        mc = mix(mc, vec3(0.86, 0.30, 0.10), exp(-dot(th * vec2(1.15, 1.45), th * vec2(1.15, 1.45)) * 2.3) * (0.28 + 0.46 * jaw));
        mc *= 0.82 + 0.20 * sin(mr.y * 18.0 + mr.x * 4.0);
        put(C, A, fillM, mc);
        // throat / tongue
        float tw = sin(T * 5.8) * 0.035;
        vec2 t0 = vec2(0.0, mawC.y + 0.03);
        vec2 t1 = vec2(-0.045 + tw, mawC.y - 0.08);
        vec2 t2 = vec2(0.040 + tw, mawC.y - 0.17);
        vec2 t3 = vec2(-0.015 + tw * 1.4, mawC.y - 0.245);
        float dT = chain4(q, t0, t1, t2, t3, 0.078, 0.046);
        float fillT = smoothstep(aa * 1.4, -aa * 1.4, dT) * smoothstep(aa * 2.0, -aa * 2.0, dMaw + 0.016) * smoothstep(0.12, 0.35, jaw);
        vec3 tc = mix(vec3(0.32, 0.045, 0.032), vec3(0.86, 0.22, 0.13), smoothstep(0.0, -0.050, dT));
        put(C, A, fillT, tc);
    }

    // ---------------- upper fangs and teeth ----------------
    for (int k = 0; k < 2; k++) {
        float s = (k == 0) ? -1.0 : 1.0;
        vec2 f0 = vec2(s * 0.205, -0.285);
        vec2 f1 = vec2(s * (0.222 + 0.022 * jaw), -0.285 - (0.220 + 0.145 * jaw));
        drawTooth(C, A, q, f0, f1, 0.058, 0.005, 1.0, aa, s * 0.014);
        drawTooth(C, A, q, vec2(s * 0.076, -0.286), vec2(s * 0.080, -0.286 - 0.070 - 0.046 * jaw), 0.034, 0.005, 1.0, aa, 0.0);
        drawTooth(C, A, q, vec2(s * 0.325, -0.258), vec2(s * 0.317, -0.258 - 0.056 - 0.036 * jaw), 0.032, 0.005, 1.0, aa, -s * 0.004);
    }

    // ---------------- lower jaw ----------------
    float yj = -0.415 - 0.465 * jaw;
    float dJaw = sdEllipse(q - vec2(0.0, yj), vec2(0.355, 0.122));
    dJaw = smin(dJaw, sdEllipse(q - vec2(0.0, yj - 0.035), vec2(0.255, 0.112)), 0.055);
    if (dJaw < aa * 2.5) {
        float fillJ = smoothstep(aa * 1.5, -aa * 1.5, dJaw);
        float gAmtJ = gild * (0.30 + 0.50 * smoothstep(0.0, 0.30, abs(q.x))) * 0.85;
        float eo;
        vec3 jc = armorColor(q - vec2(0.0, yj), gAmtJ, 1.52, 5.1, eo);
        jc *= 0.70 + 0.36 * smoothstep(yj - 0.10, yj + 0.08, q.y);
        put(C, A, fillJ, jc);
        float lipD = sdEllipse(q - vec2(0.0, yj), vec2(0.352, 0.120));
        float lip = smoothstep(aa * 2.2, aa * 0.7, abs(lipD + 0.010)) * smoothstep(yj + 0.015, yj + 0.055, q.y);
        put(C, A, lip * 0.86, mix(inkCol * 0.8, goldM(0.82, 0.42), gild));
    }
    // lower fangs
    {
        float lo = smoothstep(0.02, 0.25, jaw);
        for (int k = 0; k < 2; k++) {
            float s = (k == 0) ? -1.0 : 1.0;
            drawTooth(C, A, q, vec2(s * 0.160, yj + 0.060), vec2(s * (0.146 - 0.024 * jaw), yj + 0.060 + 0.150 + 0.070 * jaw), 0.050, 0.005, lo, aa, -s * 0.010);
            drawTooth(C, A, q, vec2(s * 0.050, yj + 0.078), vec2(s * 0.051, yj + 0.078 + 0.064 + 0.026 * jaw), 0.030, 0.004, lo, aa, 0.0);
            drawTooth(C, A, q, vec2(s * 0.270, yj + 0.058), vec2(s * 0.264, yj + 0.058 + 0.055 + 0.024 * jaw), 0.028, 0.004, lo, aa, 0.0);
        }
    }

    // ---------------- upper lip line with flared corners ----------------
    {
        float dLip = chain5(q, vec2(-0.405, -0.262), vec2(-0.185, -0.318), vec2(0.0, -0.292), vec2(0.185, -0.318), vec2(0.405, -0.262), 0.062, 0.062);
        float fillL = smoothstep(aa * 1.5, -aa * 1.5, dLip);
        float coreL = smoothstep(0.0, -0.048, dLip);
        vec3 lc = mix(inkCol, goldM(0.74, 0.28), gild * (0.30 + 0.46 * smoothstep(0.25, 0.85, coreL)));
        lc *= 0.72 + 0.32 * coreL;
        put(C, A, fillL, lc);
        for (int k = 0; k < 2; k++) {
            float s = (k == 0) ? -1.0 : 1.0;
            float wv = sin(T * 3.0 + s * 1.2);
            vec2 a = vec2(s * 0.385, -0.255), b = vec2(s * 0.515, -0.190 + 0.015 * wv), c = vec2(s * 0.615, -0.125 + 0.03 * wv), d = vec2(s * 0.69, -0.055 + 0.04 * wv);
            drawLock(C, A, q, a, b, c, d, 0.054, 0.010, inkCol, gGold, gild * 0.60, aa, 131.0 + s);
        }
    }

    // ---------------- nose and nostrils ----------------
    {
        float dNose = sdEllipse(q - vec2(0.0, -0.28), vec2(0.140, 0.064));
        put(C, A, smoothstep(aa * 1.5, -aa * 1.5, dNose) * 0.45, mix(inkCol * 0.9, goldM(0.60, 0.22), gild * 0.42));
        for (int k = 0; k < 2; k++) {
            float s = (k == 0) ? -1.0 : 1.0;
            vec2 nc = vec2(s * 0.105, -0.258);
            vec2 nl = rot(-s * 0.46) * (q - nc);
            float dOut = sdEllipse(nl, vec2(0.064, 0.039));
            float dIn = sdEllipse(rot(-s * 0.46) * (q - nc - vec2(-s * 0.008, 0.004)), vec2(0.038, 0.020));
            vec3 rim = mix(inkCol * 1.3, goldM(0.80, 0.32), gild * 0.74);
            put(C, A, smoothstep(aa * 1.4, -aa * 1.4, dOut), rim);
            put(C, A, smoothstep(aa * 1.2, -aa * 1.2, dIn), vec3(0.016, 0.014, 0.013));
            float dBrow = chain4(q, nc + vec2(-s * 0.095, 0.070), nc + vec2(-s * 0.01, 0.098), nc + vec2(s * 0.065, 0.080), nc + vec2(s * 0.095, 0.042), 0.019, 0.007);
            put(C, A, smoothstep(aa * 1.3, -aa * 1.3, dBrow) * 0.82, mix(inkCol * 0.85, goldM(0.72, 0.32), gild * 0.58));
        }
    }

    // ---------------- fierce golden eyes ----------------
    for (int k = 0; k < 2; k++) {
        float s = (k == 0) ? -1.0 : 1.0;
        vec2 ec = vec2(s * 0.335, 0.222);
        vec2 el = rot(-s * 0.25) * (q - ec);
        float dSock = sdEllipse(el, vec2(0.190, 0.112));
        float fillSock = smoothstep(aa * 1.5, -aa * 1.5, dSock);
        put(C, A, fillSock, mix(vec3(0.018, 0.016, 0.015), vec3(0.060, 0.044, 0.030), smoothstep(0.05, -0.05, dSock) * 0.7));
        float dEye = sdEllipse(el, vec2(0.158, 0.060));
        float halo = exp(-max(dEye, 0.0) * 21.0);
        C += vec3(1.0, 0.66, 0.20) * halo * (0.05 + 0.34 * eye) * (0.8 + 0.2 * sin(T * 9.0 + s));
        if (dEye < aa * 2.5) {
            float fe = smoothstep(aa * 1.3, -aa * 1.3, dEye);
            vec2 ir = el / vec2(0.158, 0.060);
            float rlen = length(ir);
            vec3 irisCol = mix(vec3(0.14, 0.085, 0.032), vec3(0.86, 0.56, 0.14), eye);
            irisCol = mix(irisCol, mix(vec3(0.40, 0.23, 0.065), vec3(1.0, 0.90, 0.46), eye), smoothstep(0.95, 0.15, rlen));
            irisCol *= 0.90 + 0.10 * smoothstep(0.2, 0.9, rlen);
            float rim = smoothstep(0.80, 1.0, rlen);
            vec2 pw = q - ec - vec2(-s * 0.006, 0.0);
            float dPup = sdEllipse(pw, vec2(0.025 + 0.006 * (1.0 - eye), 0.056));
            float pup = smoothstep(aa * 1.0, -aa * 1.0, dPup);
            vec3 col = mix(irisCol, vec3(0.014, 0.012, 0.011), max(pup, rim * 0.95));
            // white-hot pinpoint highlight
            vec2 hl = q - ec - vec2(-s * 0.032, 0.015 + 0.004 * sin(T * 2.4));
            float h1 = smoothstep(0.023, 0.004, length(hl));
            col = mix(col, vec3(1.0, 0.97, 0.88), h1 * (0.60 + 0.40 * eye));
            put(C, A, fe, col);
            C += vec3(1.0, 0.58, 0.15) * fe * eye * (0.08 + 0.20 * pow(max(0.0, 1.0 - rlen), 2.0)) * (1.0 - 0.92 * pup);
        }
        // upper eyelid: an overhanging ink-and-gold lid that narrows the eye
        float dLid = chain4(el, vec2(-0.168, 0.032), vec2(-0.065, 0.067), vec2(0.065, 0.067), vec2(0.168, 0.030), 0.028, 0.022);
        put(C, A, smoothstep(aa * 1.4, -aa * 1.4, dLid) * 0.96, mix(inkCol * 0.9, goldM(0.70, 0.25), gild * 0.40));
    }

    // ---------------- flame eyebrows ----------------
    for (int k = 0; k < 2; k++) {
        float s = (k == 0) ? -1.0 : 1.0;
        float wb = sin(T * 3.0 + s * 1.3);
        vec2 b0 = vec2(s * 0.085, 0.318), b1 = vec2(s * 0.265, 0.392), b2 = vec2(s * 0.475, 0.425 + 0.010 * wb), b3 = vec2(s * 0.665, 0.535 + 0.045 * wb);
        drawLock(C, A, q, b0, b1, b2, b3, 0.070, 0.014, inkCol * 0.92, goldM(0.80, 0.32), gild * 0.58, aa, 31.0 + s * 2.0);
        vec2 c0 = vec2(s * 0.46, 0.420), c1 = vec2(s * 0.66, 0.450), c2 = vec2(s * 0.84, 0.470 + 0.040 * sin(T * 3.3 + s)), c3 = vec2(s * 0.98, 0.575 + 0.050 * sin(T * 3.05 + 1.0 + s));
        drawLock(C, A, q, c0, c1, c2, c3, 0.042, 0.009, inkCol, goldM(0.82, 0.35), gild * 0.46, aa, 41.0 + s * 1.9);
    }

    // ---------------- beard ----------------
    for (int i = 0; i < 5; i++) {
        float fi = float(i);
        float x0 = -0.155 + 0.0775 * fi;
        float sw = sin(T * 3.05 + fi * 1.1 + 0.2);
        float sw2 = sin(T * 4.1 + fi * 0.75 + 1.0);
        vec2 a = vec2(x0, yj - 0.062);
        vec2 b = vec2(x0 * 1.28 + 0.018 * sw, yj - 0.185);
        vec2 c = vec2(x0 * 1.62 + 0.042 * sw2, yj - 0.315);
        vec2 d = vec2(x0 * 1.96 + 0.072 * sw, max(-1.33, yj - 0.435 - 0.06 * abs(x0) / 0.155 + 0.024 * sw2));
        drawLock(C, A, q, a, b, c, d, 0.046, 0.010, inkCol, goldM(0.80, 0.32), gild * 0.42, aa, 61.0 + fi * 2.4);
    }

    // ---------------- long sweeping whiskers (smooth cubics) ----------------
    for (int k = 0; k < 2; k++) {
        float s = (k == 0) ? -1.0 : 1.0;
        float sw1 = sin(T * 2.90 + 0.3 * s), sw2 = sin(T * 3.45 + 1.2 + 0.4 * s), sw3 = sin(T * 2.40 + 2.0 + 0.3 * s);
        vec2 w0 = vec2(s * 0.275, -0.222);
        vec2 w1 = vec2(s * (0.560 + 0.030 * sw2), -0.520 + 0.050 * sw1);
        vec2 w2 = vec2(s * (0.940 + 0.040 * sw1), -0.540 + 0.085 * sw2);
        vec2 w3 = vec2(s * (1.165 + 0.055 * sw2), 0.055 + 0.120 * sw3);
        drawWhiskerB(C, A, q, w0, w1, w2, w3, 0.040, 0.006, gild, aa, 50.0 + s);
        // shorter secondary barbel curling under the cheek
        vec2 u0 = vec2(s * 0.300, -0.285);
        vec2 u1 = vec2(s * (0.560 + 0.025 * sw1), -0.520 + 0.035 * sw2);
        vec2 u2 = vec2(s * (0.740 + 0.045 * sw2), -0.760 + 0.060 * sw1);
        vec2 u3 = vec2(s * (0.690 + 0.060 * sw3), -0.930 + 0.070 * sw1);
        drawWhiskerB(C, A, q, u0, u1, u2, u3, 0.026, 0.005, gild, aa, 57.0 + s);
    }

    // crown wisps between the antlers
    for (int k = 0; k < 2; k++) {
        float s = (k == 0) ? -1.0 : 1.0;
        float wv = sin(T * 3.2 + s * 1.1 + 0.6);
        vec2 a = vec2(s * 0.07, 0.50), b = vec2(s * 0.11, 0.66), c = vec2(s * 0.14, 0.80 + 0.02 * wv), d = vec2(s * 0.21, 0.88 + 0.035 * wv);
        drawLock(C, A, q, a, b, c, d, 0.042, 0.009, inkCol, gGold, gild * 0.45, aa, 71.0 + s);
    }

    return vec4(C, clamp(A, 0.0, 1.0));
}

// ===========================================================================
// PROFILE DRAGON HEAD (flight, enso formation, side tracking)
// local coords: +x toward snout, +y up
// ===========================================================================
vec4 headSide(vec2 q) {
    float T = uT;
    float jaw = clamp(uJaw, 0.0, 1.0);
    float eye = clamp(uEye, 0.0, 1.0);
    float gild = clamp(uGild, 0.0, 1.0);
    float aa = uAA;
    vec3 C = vec3(0.0); float A = 0.0;
    vec3 inkCol = vec3(0.034, 0.031, 0.029);
    vec3 gGold = goldM(0.76, 0.28);

    float dAura = sdEllipse(q - vec2(0.02, 0.14), vec2(0.84, 0.68));
    C += vec3(0.045, 0.038, 0.032) * exp(-max(dAura, 0.0) * 3.8) * 0.42;
    C += vec3(0.28, 0.18, 0.06) * exp(-dot((q - vec2(0.22, 0.25)) * vec2(1.0, 1.25), (q - vec2(0.22, 0.25)) * vec2(1.0, 1.25)) * 2.4) * (0.03 + 0.14 * eye);

    vec2 hinge = vec2(-0.02, -0.055);
    float ang = -jaw * 0.34;
    vec2 qj = rot(-ang) * (q - hinge) + hinge;

    // ---------------- mane volume behind the skull ----------------
    {
        float dm = sdEllipse(q - vec2(-0.36, 0.20), vec2(0.30, 0.30));
        dm = smin(dm, sdEllipse(q - vec2(-0.50, 0.36), vec2(0.22, 0.18)), 0.10);
        dm = smin(dm, sdEllipse(q - vec2(-0.52, -0.04), vec2(0.24, 0.24)), 0.10);
        dm = smin(dm, sdEllipse(q - vec2(-0.42, -0.24), vec2(0.22, 0.18)), 0.10);
        drawManeCloud(C, A, q, dm, inkCol, aa, 5.7, 0.82);
    }

    // ---------------- mane locks streaming backward ----------------
    const vec2 S0[5] = vec2[5](vec2(-0.10, 0.42), vec2(-0.22, 0.33), vec2(-0.28, 0.20), vec2(-0.26, 0.05), vec2(-0.19, -0.07));
    const vec2 S1[5] = vec2[5](vec2(-0.34, 0.66), vec2(-0.52, 0.49), vec2(-0.60, 0.24), vec2(-0.55, -0.04), vec2(-0.42, -0.25));
    const vec2 S2[5] = vec2[5](vec2(-0.62, 0.76), vec2(-0.82, 0.50), vec2(-0.90, 0.12), vec2(-0.80, -0.28), vec2(-0.60, -0.50));
    const vec2 S3[5] = vec2[5](vec2(-0.90, 0.72), vec2(-1.06, 0.40), vec2(-1.10, -0.04), vec2(-0.98, -0.44), vec2(-0.74, -0.70));
    for (int i = 4; i >= 0; i--) {
        float fi = float(i);
        float sw1 = sin(T * 2.75 + fi * 1.3 + 0.5);
        float sw2 = sin(T * 3.70 + fi * 0.85 + 1.5);
        vec2 a = S0[i];
        vec2 b = S1[i] + vec2(0.0, 0.024 * sw1);
        vec2 c = S2[i] + vec2(-0.028 * sw2, 0.045 * sw1);
        vec2 d = S3[i] + vec2(-0.045 * sw1 - 0.020 * sw2, 0.075 * sw1 + 0.025 * sin(T * 4.2 + fi * 2.0));
        drawLock(C, A, q, a, b, c, d, 0.074 - 0.006 * fi, 0.010, inkCol, gGold, gild * (0.36 - 0.03 * fi), aa, 81.0 + fi * 2.9);
    }

    // ---------------- antler ----------------
    drawGoldChain(C, A, q, vec2(-0.05, 0.41), vec2(-0.22, 0.62), vec2(-0.40, 0.80), vec2(-0.60, 0.93), 0.082, 0.017, gild, aa, 3.3, 0.20);
    drawGoldChain(C, A, q, vec2(-0.22, 0.62), vec2(-0.09, 0.82), vec2(0.03, 0.91), vec2(0.085, 0.955), 0.044, 0.010, gild, aa, 6.1, 0.12);
    drawGoldChain(C, A, q, vec2(-0.40, 0.80), vec2(-0.55, 0.73), vec2(-0.67, 0.75), vec2(-0.76, 0.82), 0.037, 0.009, gild, aa, 8.2, 0.08);
    drawGoldChain(C, A, q, vec2(-0.05, 0.41), vec2(-0.11, 0.45), vec2(-0.16, 0.50), vec2(-0.18, 0.55), 0.086, 0.066, gild, aa, 10.3, 0.05);

    // ---------------- ear ----------------
    {
        vec2 eq = rot(0.95) * (q - vec2(-0.16, 0.29));
        float dEar = sdEllipse(eq, vec2(0.125, 0.052));
        if (dEar < aa * 2.0) {
            put(C, A, smoothstep(aa * 1.4, -aa * 1.4, dEar), mix(inkCol * 1.1, goldM(0.68, 0.22), gild * 0.55));
            float dIn = sdEllipse(eq - vec2(0.022, 0.0), vec2(0.075, 0.023));
            put(C, A, smoothstep(aa * 1.2, -aa * 1.2, dIn) * 0.7, vec3(0.028, 0.024, 0.022));
        }
    }

    // ---------------- head mass ----------------
    float dHead = sdEllipse(q - vec2(-0.05, 0.18), vec2(0.32, 0.26));
    dHead = smin(dHead, sdEllipse(q - vec2(0.14, 0.245), vec2(0.23, 0.19)), 0.10);
    dHead = smin(dHead, sdEllipse(rot(-0.05) * (q - vec2(0.45, 0.085)), vec2(0.32, 0.145)), 0.10);
    dHead = smin(dHead, sdEllipse(q - vec2(0.79, 0.095), vec2(0.155, 0.125)), 0.09);
    dHead = smin(dHead, sdEllipse(q - vec2(0.02, -0.02), vec2(0.26, 0.21)), 0.10);
    dHead = smin(dHead, sdEllipse(rot(-0.04) * (q - vec2(0.46, -0.045)), vec2(0.36, 0.085)), 0.08);
    if (dHead < aa * 2.5) {
        float fillH = smoothstep(aa * 1.5, -aa * 1.5, dHead);
        float goldZone = smoothstep(0.10, 0.50, (q.y - 0.10) * 1.55 - (q.x - 0.42) * 0.58 + 0.10 * (fbm3(q * 5.0 + 3.0) - 0.5) * 2.0 + 0.20);
        float gym = (q.y - 0.22 - 0.16 * q.x) / 0.105;
        goldZone *= 1.0 - 0.60 * exp(-gym * gym) * smoothstep(0.72, 0.22, q.x);
        float eo;
        vec3 acol = armorColor(q, gild * goldZone, 1.30, 3.7, eo);
        acol *= 0.74 + 0.34 * smoothstep(-0.20, 0.28, q.y);
        put(C, A, fillH, acol);
        // dark muzzle bands
        float wrCoord = (q.x * 0.9 + 0.6 * (q.y - 0.10) + 0.03 * sin(q.y * 14.0)) / 0.088;
        float wl = 1.0 - smoothstep(0.0, 0.09, min(fract(wrCoord), 1.0 - fract(wrCoord)));
        float wmask = smoothstep(0.84, 0.72, q.x) * smoothstep(0.20, 0.30, q.x) * smoothstep(-0.02, 0.02, q.y) * smoothstep(0.18, 0.12, q.y);
        put(C, A, fillH * wl * wmask * 0.42, vec3(0.018, 0.016, 0.015));
        // brow ridge dark accent
        float rxm = (q.y - 0.34 + 0.18 * q.x) / 0.050;
        float ridgeM = exp(-rxm * rxm) * smoothstep(0.02, 0.16, q.x) * smoothstep(0.50, 0.34, q.x);
        put(C, A, fillH * ridgeM * 0.26, vec3(0.016, 0.014, 0.013));
    }

    // ---------------- maw ----------------
    float mawRx = 0.365;
    float mawRy = 0.050 + 0.195 * jaw;
    vec2 mawC = vec2(0.44, -0.095 - 0.165 * jaw);
    float dMaw = sdEllipse(rot(-0.10 * jaw) * (q - mawC), vec2(mawRx, mawRy));
    if (jaw > 0.02 && dMaw < aa * 2.0) {
        float fillM = smoothstep(aa * 1.5, -aa * 1.5, dMaw);
        vec2 mr = (q - mawC) / vec2(mawRx, mawRy);
        vec3 mc = mix(vec3(0.045, 0.015, 0.015), vec3(0.40, 0.055, 0.030), smoothstep(1.0, 0.15, length(mr * vec2(0.85, 0.9))));
        vec2 th = mr + vec2(0.55, 0.10);
        mc = mix(mc, vec3(0.86, 0.30, 0.10), exp(-dot(th * vec2(0.9, 1.4), th * vec2(0.9, 1.4)) * 2.2) * (0.28 + 0.44 * jaw));
        put(C, A, fillM, mc);
        float tw = sin(T * 5.6) * 0.035;
        vec2 t0 = vec2(0.20, -0.085 - 0.22 * jaw);
        vec2 t1 = vec2(0.41, -0.125 - 0.27 * jaw + tw);
        vec2 t2 = vec2(0.61, -0.135 - 0.30 * jaw - tw);
        vec2 t3 = vec2(0.75, -0.10 - 0.24 * jaw + tw * 0.6);
        float dT = chain4(q, t0, t1, t2, t3, 0.060, 0.032);
        float fillT = smoothstep(aa * 1.4, -aa * 1.4, dT) * smoothstep(aa * 2.0, -aa * 2.0, dMaw + 0.016) * smoothstep(0.12, 0.35, jaw);
        vec3 tc = mix(vec3(0.32, 0.045, 0.032), vec3(0.86, 0.22, 0.13), smoothstep(0.0, -0.045, dT));
        put(C, A, fillT, tc);
    }

    // ---------------- upper fangs and teeth ----------------
    for (int i = 0; i < 2; i++) {
        float x = (i == 0) ? 0.585 : 0.735;
        vec2 a = vec2(x, -0.030);
        vec2 b = vec2(x + 0.020 + 0.016 * jaw, -0.030 - (0.180 + 0.115 * jaw));
        drawTooth(C, A, q, a, b, 0.050, 0.005, 1.0, aa, 0.010);
    }
    drawTooth(C, A, q, vec2(0.465, -0.040), vec2(0.472, -0.040 - 0.062 - 0.036 * jaw), 0.030, 0.005, 1.0, aa, 0.0);
    drawTooth(C, A, q, vec2(0.525, -0.035), vec2(0.531, -0.035 - 0.052 - 0.030 * jaw), 0.027, 0.004, 1.0, aa, 0.0);
    drawTooth(C, A, q, vec2(0.66, -0.024), vec2(0.667, -0.024 - 0.054 - 0.030 * jaw), 0.027, 0.004, 1.0, aa, 0.0);
    drawTooth(C, A, q, vec2(0.80, -0.010), vec2(0.805, -0.010 - 0.055 - 0.024 * jaw), 0.026, 0.004, 1.0, aa, 0.0);

    // ---------------- lower jaw ----------------
    float dJaw = sdEllipse(qj - vec2(0.36, -0.130), vec2(0.42, 0.094));
    dJaw = smin(dJaw, sdEllipse(qj - vec2(0.60, -0.155), vec2(0.16, 0.085)), 0.055);
    if (dJaw < aa * 2.5) {
        float fillJ = smoothstep(aa * 1.5, -aa * 1.5, dJaw);
        float gAmtJ = gild * (0.34 + 0.52 * smoothstep(0.05, 0.45, qj.x - 0.18));
        float eo;
        vec3 jc = armorColor(qj - vec2(0.36, -0.130), gAmtJ, 1.48, 6.3, eo);
        jc *= 0.68 + 0.38 * smoothstep(-0.27, -0.03, qj.y);
        put(C, A, fillJ, jc);
        float lipD = sdEllipse(qj - vec2(0.36, -0.130), vec2(0.416, 0.092));
        float lip = smoothstep(aa * 2.2, aa * 0.7, abs(lipD + 0.010)) * smoothstep(-0.145, -0.095, qj.y);
        put(C, A, lip * 0.86, mix(inkCol * 0.8, goldM(0.82, 0.42), gild));
    }
    // lower fangs
    {
        float lo = smoothstep(0.02, 0.25, jaw);
        for (int i = 0; i < 2; i++) {
            float x = (i == 0) ? 0.42 : 0.55;
            vec2 la = vec2(x, -0.066);
            vec2 lb = vec2(x - 0.016 - 0.018 * jaw, -0.066 + 0.135 + 0.055 * jaw);
            vec2 wa = rot(ang) * (la - hinge) + hinge;
            vec2 wb = rot(ang) * (lb - hinge) + hinge;
            drawTooth(C, A, q, wa, wb, 0.042, 0.005, lo, aa, (i == 0) ? 0.008 : 0.004);
        }
        drawTooth(C, A, q, rot(ang) * (vec2(0.635, -0.080) - hinge) + hinge, rot(ang) * (vec2(0.633, -0.080 + 0.062 + 0.024 * jaw) - hinge) + hinge, 0.027, 0.004, lo, aa, 0.0);
        drawTooth(C, A, q, rot(ang) * (vec2(0.48, -0.076) - hinge) + hinge, rot(ang) * (vec2(0.479, -0.076 + 0.052 + 0.018 * jaw) - hinge) + hinge, 0.024, 0.004, lo, aa, 0.0);
    }

    // ---------------- upper lip line ----------------
    {
        float dLip = chain4(q, vec2(0.12, -0.028), vec2(0.36, -0.070), vec2(0.62, -0.058), vec2(0.82, -0.022), 0.060, 0.044);
        float fillL = smoothstep(aa * 1.5, -aa * 1.5, dLip);
        float coreL = smoothstep(0.0, -0.042, dLip);
        vec3 lc = mix(inkCol, goldM(0.74, 0.28), gild * (0.30 + 0.46 * coreL));
        lc *= 0.72 + 0.32 * coreL;
        put(C, A, fillL, lc);
    }

    // ---------------- nose and nostril ----------------
    {
        vec2 nc = vec2(0.885, 0.115);
        vec2 nl = rot(0.5) * (q - nc);
        float dOut = sdEllipse(nl, vec2(0.058, 0.036));
        float dIn = sdEllipse(rot(0.5) * (q - nc - vec2(0.008, -0.003)), vec2(0.034, 0.018));
        put(C, A, smoothstep(aa * 1.4, -aa * 1.4, dOut), mix(inkCol * 1.3, goldM(0.80, 0.32), gild * 0.72));
        put(C, A, smoothstep(aa * 1.2, -aa * 1.2, dIn), vec3(0.016, 0.014, 0.013));
        float dBrow = chain4(q, vec2(0.79, 0.175), vec2(0.88, 0.203), vec2(0.96, 0.185), vec2(0.98, 0.145), 0.021, 0.007);
        put(C, A, smoothstep(aa * 1.3, -aa * 1.3, dBrow) * 0.82, mix(inkCol * 0.85, goldM(0.72, 0.32), gild * 0.56));
    }

    // ---------------- fierce golden eye ----------------
    {
        vec2 ec = vec2(0.225, 0.262);
        vec2 el = rot(0.11) * (q - ec);
        float dSock = sdEllipse(el, vec2(0.165, 0.098));
        put(C, A, smoothstep(aa * 1.5, -aa * 1.5, dSock), mix(vec3(0.018, 0.016, 0.015), vec3(0.060, 0.044, 0.030), smoothstep(0.05, -0.05, dSock) * 0.7));
        float dEye = sdEllipse(el, vec2(0.132, 0.052));
        float halo = exp(-max(dEye, 0.0) * 22.0);
        C += vec3(1.0, 0.66, 0.20) * halo * (0.05 + 0.32 * eye) * (0.8 + 0.2 * sin(T * 9.0));
        if (dEye < aa * 2.5) {
            float fe = smoothstep(aa * 1.3, -aa * 1.3, dEye);
            vec2 ir = el / vec2(0.132, 0.052);
            float rlen = length(ir);
            vec3 irisCol = mix(vec3(0.14, 0.085, 0.032), vec3(0.86, 0.56, 0.14), eye);
            irisCol = mix(irisCol, mix(vec3(0.40, 0.23, 0.065), vec3(1.0, 0.90, 0.46), eye), smoothstep(0.95, 0.15, rlen));
            float rim = smoothstep(0.80, 1.0, rlen);
            vec2 pw = q - ec - vec2(0.026, 0.001);
            float dPup = sdEllipse(pw, vec2(0.050 + 0.008 * (1.0 - eye), 0.021));
            float pup = smoothstep(aa * 1.0, -aa * 1.0, dPup);
            vec3 col = mix(irisCol, vec3(0.014, 0.012, 0.011), max(pup, rim * 0.95));
            vec2 hl = q - ec - vec2(0.006, 0.022);
            col = mix(col, vec3(1.0, 0.97, 0.88), smoothstep(0.020, 0.004, length(hl)) * (0.60 + 0.40 * eye));
            put(C, A, fe, col);
            C += vec3(1.0, 0.58, 0.15) * fe * eye * (0.08 + 0.20 * pow(max(0.0, 1.0 - rlen), 2.0)) * (1.0 - 0.92 * pup);
        }
        float dLid = chain4(el, vec2(-0.145, 0.028), vec2(-0.05, 0.058), vec2(0.06, 0.056), vec2(0.145, 0.022), 0.024, 0.018);
        put(C, A, smoothstep(aa * 1.4, -aa * 1.4, dLid) * 0.96, mix(inkCol * 0.9, goldM(0.70, 0.25), gild * 0.38));
    }

    // ---------------- flame brow ----------------
    {
        float wb = sin(T * 2.95 + 0.4);
        vec2 b0 = vec2(-0.02, 0.345), b1 = vec2(0.185, 0.405), b2 = vec2(0.425, 0.425 + 0.010 * wb), b3 = vec2(0.625, 0.535 + 0.045 * wb);
        drawLock(C, A, q, b0, b1, b2, b3, 0.066, 0.013, inkCol * 0.92, goldM(0.8, 0.32), gild * 0.56, aa, 93.0);
        vec2 c0 = vec2(0.41, 0.43), c1 = vec2(0.62, 0.46), c2 = vec2(0.82, 0.50 + 0.04 * sin(T * 3.3)), c3 = vec2(0.95, 0.61 + 0.05 * sin(T * 3.05 + 1.0));
        drawLock(C, A, q, c0, c1, c2, c3, 0.040, 0.009, inkCol, goldM(0.82, 0.35), gild * 0.45, aa, 96.0);
    }

    // ---------------- cheek lock in front of the shoulder ----------------
    {
        float wm = sin(T * 2.8 + 1.2);
        vec2 a = vec2(0.05, 0.12), b = vec2(0.13, -0.06), c = vec2(0.15, -0.27 + 0.03 * wm), d = vec2(0.08, -0.47 + 0.055 * wm);
        drawLock(C, A, q, a, b, c, d, 0.064, 0.013, inkCol, gGold, gild * 0.38, aa, 99.0);
    }

    // ---------------- beard ----------------
    for (int i = 0; i < 3; i++) {
        float fi = float(i);
        float sw = sin(T * 3.0 + fi * 1.25 + 0.4);
        vec2 la = vec2(0.38 + 0.105 * fi, -0.195 + 0.010 * fi);
        vec2 lb = vec2(0.34 + 0.11 * fi, -0.39 + 0.01 * fi + 0.028 * sw);
        vec2 lc = vec2(0.24 + 0.12 * fi + 0.03 * sw, -0.57 + 0.02 * fi);
        vec2 ld = vec2(0.15 + 0.12 * fi + 0.045 * sw, -0.74 + 0.03 * fi + 0.022 * sin(T * 4.0 + fi));
        vec2 wa = rot(ang) * (la - hinge) + hinge;
        vec2 wb = rot(ang) * (lb - hinge) + hinge;
        vec2 wc = rot(ang * 0.7) * (lc - hinge) + hinge;
        vec2 wd = rot(ang * 0.45) * (ld - hinge) + hinge;
        drawLock(C, A, q, wa, wb, wc, wd, 0.046, 0.010, inkCol, goldM(0.80, 0.32), gild * 0.40, aa, 111.0 + fi * 2.2);
    }

    // ---------------- whiskers (smooth cubics trailing backward) ----------------
    {
        float sw1 = sin(T * 2.9), sw2 = sin(T * 3.5 + 0.8), sw3 = sin(T * 2.45 + 1.9);
        vec2 w0 = vec2(0.845, 0.020);
        vec2 w1 = vec2(1.080, -0.070 + 0.040 * sw1);
        vec2 w2 = vec2(1.200, -0.310 + 0.070 * sw2);
        vec2 w3 = vec2(1.040, -0.500 + 0.095 * sw3);
        drawWhiskerB(C, A, q, w0, w1, w2, w3, 0.036, 0.006, gild, aa, 120.0);
        vec2 u0 = vec2(0.820, -0.080);
        vec2 u1 = vec2(1.000, -0.200 + 0.030 * sw2);
        vec2 u2 = vec2(1.060, -0.380 + 0.050 * sw3);
        vec2 u3 = vec2(0.920, -0.540 + 0.065 * sw1);
        drawWhiskerB(C, A, q, u0, u1, u2, u3, 0.026, 0.005, gild, aa, 124.0);
    }

    return vec4(C, clamp(A, 0.0, 1.0));
}

void main() {
    vec4 res;
    if (uMode < 0.5) res = headFront(vQ);
    else res = headSide(vQ);
    res *= uAlpha;
    fragColor = res;
}
