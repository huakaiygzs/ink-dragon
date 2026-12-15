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

vec3 goldM(float shade, float spec, float tint) {
    vec3 dark = vec3(0.20, 0.105, 0.028);
    vec3 mid = vec3(0.72, 0.475, 0.135);
    vec3 hi = vec3(1.0, 0.835, 0.47);
    vec3 wh = vec3(1.0, 0.975, 0.88);
    vec3 c = mix(dark, mid, smoothstep(0.0, 0.55, shade));
    c = mix(c, hi, smoothstep(0.55, 0.95, shade));
    c = mix(c, wh, clamp(spec, 0.0, 1.0));
    return c * tint;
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

void drawGoldChain(inout vec3 C, inout float A, vec2 q, vec2 a, vec2 b, vec2 c, vec2 d,
                   float r0, float r1, float gild, float aa, float seed, float glow) {
    float dist = chain4(q, a, b, c, d, r0, r1);
    if (dist > aa * 8.0 + 0.025) return;
    float fill = smoothstep(aa * 1.6, -aa * 1.6, dist);
    float core = smoothstep(0.0, -r0 * 0.72, dist);
    float n = vnoise(q * 21.0 + seed);
    float n2 = fbm2(q * 3.2 + seed);
    float lum = 0.42 + 0.44 * core + 0.16 * (n - 0.5) + 0.08 * (n2 - 0.5);
    float spec = core * core * (0.45 + 0.55 * n);
    vec3 g = goldM(lum, spec * 0.85, 1.0);
    vec3 ink = mix(vec3(0.030, 0.027, 0.024), vec3(0.20, 0.16, 0.11), 0.25 + 0.55 * core);
    ink *= 0.80 + 0.35 * n2;
    vec3 col = mix(ink, g, clamp(gild, 0.0, 1.0));
    col *= 0.66 + 0.34 * smoothstep(0.0, 0.55, core);
    col += vec3(0.28, 0.19, 0.06) * glow * gild * spec;
    put(C, A, fill, col);
}

void drawLock(inout vec3 C, inout float A, vec2 q, vec2 a, vec2 b, vec2 c, vec2 d,
              float r0, float r1, vec3 inkCol, vec3 gCol, float goldAmt, float aa, float seed) {
    float dist = chain4(q, a, b, c, d, r0, r1);
    if (dist > aa * 6.0 + 0.02) return;
    float fill = smoothstep(aa * 1.5, -aa * 1.5, dist);
    float n1 = fbm2(vec2(seed + q.x * 3.6, q.y * 4.4 + seed * 1.3));
    float n2 = vnoise(vec2((q.x + q.y) * 21.0 + seed, (q.x - q.y) * 9.0 + 3.0));
    float core = smoothstep(0.0, -r0 * 0.62, dist);
    vec3 col = mix(inkCol * 1.55, inkCol * 0.62, core);
    col += vec3(0.075, 0.058, 0.038) * core * core;
    col = mix(col, gCol, clamp(goldAmt, 0.0, 1.0) * smoothstep(0.52, 0.96, core * 0.72 + 0.28 * n1));
    float al = fill * (0.68 + 0.32 * n1) * (0.78 + 0.22 * smoothstep(0.25, 0.72, n2));
    // dry bristle streaks near edges
    al *= 1.0 - 0.25 * (1.0 - smoothstep(0.30, 0.85, n1)) * (1.0 - core);
    put(C, A, al, col);
}

// return gold/ink scaled armour colour; edgeOut = 0 at scale centres, 1 in gaps
vec3 armorColor(vec2 q, float gild, float sc, float seed, float aa, out float edgeOut) {
    vec2 gu = q * vec2(7.4, 8.2) * sc + seed;
    float row = floor(gu.y);
    gu.x += mod(row, 2.0) * 0.5;
    vec2 cell = floor(gu);
    vec2 f = fract(gu) - 0.5;
    float rr = length(vec2(f.x, f.y + 0.15));
    float edge = smoothstep(0.43, 0.66, rr);
    edgeOut = edge;
    vec2 ln = normalize(vec2(f.x, f.y + 0.12) + vec2(1e-5));
    float diff = 0.55 + 0.45 * clamp(dot(ln, normalize(vec2(-0.5, 0.8))), -1.0, 1.0);
    float spec = pow(clamp(dot(ln, normalize(vec2(-0.3, 0.95))), 0.0, 1.0), 9.0);
    float cr = hash21(cell + seed * 5.7);
    vec3 gold = goldM(diff * (1.0 - 0.34 * edge), spec * (1.0 - 0.85 * edge) + 0.14 * cr, 1.0);
    gold *= 0.88 + 0.20 * cr + 0.08 * vnoise(q * 15.0 + seed);
    vec3 ink = mix(vec3(0.024, 0.022, 0.020), vec3(0.145, 0.112, 0.075), 0.26 + 0.40 * diff);
    ink *= 1.0 - 0.48 * edge;
    ink += vec3(0.065, 0.052, 0.035) * spec * (1.0 - edge);
    vec3 col = mix(ink, gold, clamp(gild, 0.0, 1.0));
    col = mix(col, ink * 0.62, edge * 0.36);
    return col;
}

void drawTooth(inout vec3 C, inout float A, vec2 q, vec2 a, vec2 b, float r0, float r1, float alpha, float aa, float bend) {
    vec2 mid = (a + b) * 0.5 + vec2(bend, 0.0);
    float d = chain4(q, a, a + (mid - a) * 0.6, mid, b, r0, r1);
    if (d > aa * 5.0 || alpha < 0.01) return;
    float fill = smoothstep(aa * 1.3, -aa * 1.3, d);
    float t = clamp((q.y - a.y) / (b.y - a.y + (b.y > a.y ? 0.00001 : -0.00001)), 0.0, 1.0);
    vec3 ivory = mix(vec3(0.60, 0.52, 0.38), vec3(0.99, 0.95, 0.84), smoothstep(0.05, 0.70, t));
    float sheen = smoothstep(0.0, 1.0, clamp(-d / max(r0, 0.005), 0.0, 1.0));
    ivory = mix(ivory, vec3(1.0, 0.985, 0.93), smoothstep(0.55, 0.95, sheen) * 0.55);
    put(C, A, fill * alpha, ivory);
    float edge = smoothstep(aa * 2.8, aa * 0.4, abs(d + 0.0015));
    put(C, A, edge * 0.38 * alpha, vec3(0.09, 0.07, 0.05));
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
    vec3 inkCol = vec3(0.040, 0.036, 0.033);
    vec3 gGold = goldM(0.78, 0.32, 1.0);

    // dark aura and inner fire behind the head
    float dAura = sdEllipse(q - vec2(0.0, 0.02), vec2(0.86, 1.02));
    C += vec3(0.050, 0.042, 0.035) * exp(-max(dAura, 0.0) * 3.2) * 0.55;
    vec2 gq = q * vec2(0.9, 0.82) - vec2(0.0, 0.18);
    C += vec3(0.36, 0.235, 0.085) * exp(-dot(gq, gq) * 1.15) * (0.10 + 0.30 * eye + 0.10 * jaw);

    // ---------------- back mane (ten flowing locks) ----------------
    const vec2 M0[5] = vec2[5](vec2(0.22, 0.50), vec2(0.36, 0.42), vec2(0.44, 0.28), vec2(0.44, 0.10), vec2(0.34, -0.06));
    const vec2 M1[5] = vec2[5](vec2(0.52, 0.82), vec2(0.66, 0.56), vec2(0.76, 0.30), vec2(0.72, 0.04), vec2(0.58, -0.16));
    const vec2 M2[5] = vec2[5](vec2(0.74, 0.95), vec2(0.90, 0.56), vec2(0.98, 0.16), vec2(0.90, -0.18), vec2(0.74, -0.40));
    const vec2 M3[5] = vec2[5](vec2(0.92, 0.88), vec2(1.10, 0.46), vec2(1.16, 0.02), vec2(1.04, -0.40), vec2(0.84, -0.66));
    for (int i = 4; i >= 0; i--) {
        float fi = float(i);
        float sw1 = sin(T * 2.75 + fi * 1.35 + 0.3);
        float sw2 = sin(T * 3.65 + fi * 0.9 + 1.4);
        for (int k = 0; k < 2; k++) {
            float s = (k == 0) ? -1.0 : 1.0;
            vec2 a = vec2(s * M0[i].x, M0[i].y);
            vec2 b = vec2(s * (M1[i].x + 0.020 * sw2), M1[i].y + 0.025 * sw1);
            vec2 c = vec2(s * (M2[i].x + 0.036 * sw2), M2[i].y + 0.045 * sw1);
            vec2 d = vec2(s * (M3[i].x + 0.050 * sw1 + 0.022 * sw2), M3[i].y + 0.085 * sw1 + 0.028 * sin(T * 4.2 + fi * 2.0));
            float r0 = 0.090 - 0.006 * fi, r1 = 0.015;
            drawLock(C, A, q, a, b, c, d, r0, r1, inkCol, gGold, gild * (0.44 - 0.035 * fi), aa, 11.0 + fi * 3.1 + s * 1.7);
        }
    }

    // ---------------- golden antlers ----------------
    for (int k = 0; k < 2; k++) {
        float s = (k == 0) ? -1.0 : 1.0;
        vec2 h0 = vec2(s * 0.24, 0.50), h1 = vec2(s * 0.42, 0.78), h2 = vec2(s * 0.53, 1.02), h3 = vec2(s * 0.69, 1.18);
        drawGoldChain(C, A, q, h0, h1, h2, h3, 0.090, 0.022, gild, aa, 1.3 + k * 2.0, 0.30);
        drawGoldChain(C, A, q, h1, vec2(s * 0.67, 0.845), vec2(s * 0.825, 1.00), vec2(s * 0.80, 1.10), 0.052, 0.014, gild, aa, 4.1 + k, 0.20);
        drawGoldChain(C, A, q, h2, vec2(s * 0.39, 1.12), vec2(s * 0.29, 1.19), vec2(s * 0.235, 1.225), 0.044, 0.013, gild, aa, 7.7 + k, 0.15);
        // small rooted prong
        drawGoldChain(C, A, q, h1, vec2(s * 0.27, 0.86), vec2(s * 0.20, 0.90), vec2(s * 0.17, 0.95), 0.038, 0.011, gild, aa, 9.2 + k, 0.10);
    }

    // ---------------- ears ----------------
    for (int k = 0; k < 2; k++) {
        float s = (k == 0) ? -1.0 : 1.0;
        vec2 eq = rot(-s * 0.72) * (q - vec2(s * 0.59, 0.35));
        float dEar = sdEllipse(eq, vec2(0.125, 0.058));
        if (dEar < aa * 2.0) {
            vec3 ec = mix(mix(inkCol, vec3(0.16, 0.12, 0.08), 0.5), goldM(0.68, 0.22, 1.0), gild * 0.62);
            put(C, A, smoothstep(aa * 1.4, -aa * 1.4, dEar), ec);
            float dIn = sdEllipse(eq - vec2(0.025, 0.0), vec2(0.075, 0.028));
            put(C, A, smoothstep(aa * 1.2, -aa * 1.2, dIn) * 0.72, vec3(0.030, 0.026, 0.023));
        }
    }

    // ---------------- head mass with golden scales ----------------
    float dHead = sdEllipse(q - vec2(0.0, 0.26), vec2(0.44, 0.30));
    dHead = smin(dHead, sdEllipse(q - vec2(0.0, 0.42), vec2(0.26, 0.15)), 0.10);
    dHead = smin(dHead, sdEllipse(q - vec2(-0.33, 0.03), vec2(0.27, 0.25)), 0.10);
    dHead = smin(dHead, sdEllipse(q - vec2(0.33, 0.03), vec2(0.27, 0.25)), 0.10);
    dHead = smin(dHead, sdRoundBox(q - vec2(0.0, -0.05), vec2(0.26, 0.24), 0.12), 0.10);
    dHead = smin(dHead, sdEllipse(q - vec2(0.0, -0.27), vec2(0.31, 0.205)), 0.09);
    dHead = smin(dHead, sdEllipse(q - vec2(-0.25, -0.24), vec2(0.22, 0.165)), 0.08);
    dHead = smin(dHead, sdEllipse(q - vec2(0.25, -0.24), vec2(0.22, 0.165)), 0.08);
    if (dHead < aa * 2.5) {
        float fillH = smoothstep(aa * 1.5, -aa * 1.5, dHead);
        float goldZone = smoothstep(0.13, 0.52, abs(q.x) * 0.92 + q.y * 0.42 + 0.10 * (fbm3(q * 5.0 + 3.0) - 0.5) * 2.0);
        float sxm = q.x / 0.105;
        float stripe = exp(-sxm * sxm) * smoothstep(0.42, 0.05, q.y);
        float gAmt = gild * goldZone * (1.0 - 0.62 * stripe);
        float edgeO;
        vec3 acol = armorColor(q, gAmt, 1.0, 2.3, aa, edgeO);
        // darker lower muzzle, warmer lit forehead
        acol *= 0.78 + 0.30 * smoothstep(-0.45, 0.25, q.y);
        put(C, A, fillH, acol);
        // snout wrinkles
        float wrCoord = (q.y + 0.14 * abs(q.x) + 0.018 * cos(q.x * 15.0) + 0.025) / 0.064;
        float wl = 1.0 - smoothstep(0.0, 0.075, min(fract(wrCoord), 1.0 - fract(wrCoord)));
        float wmask = smoothstep(0.25, 0.17, abs(q.x)) * smoothstep(-0.03, -0.09, q.y) * smoothstep(-0.30, -0.20, q.y);
        put(C, A, fillH * wl * wmask * 0.46, vec3(0.020, 0.018, 0.016));
        // central brow ridges
        float rxm = (abs(q.x) - 0.10 - 0.20 * smoothstep(0.15, 0.45, q.y)) / 0.045;
        float ridgeL = exp(-rxm * rxm) * smoothstep(0.08, 0.24, q.y) * smoothstep(0.52, 0.36, q.y);
        put(C, A, fillH * ridgeL * 0.26, vec3(0.020, 0.018, 0.016));
    }

    // forehead cinnabar flame sigil
    {
        vec2 sg = q - vec2(0.0, 0.405);
        float dSg = sdEllipse(sg, vec2(0.028, 0.068));
        dSg = min(dSg, sdCapsule(sg, vec2(-0.025, 0.02), vec2(-0.078, 0.075), 0.018, 0.006));
        dSg = min(dSg, sdCapsule(sg, vec2(0.025, 0.02), vec2(0.078, 0.075), 0.018, 0.006));
        float fillS = smoothstep(aa * 1.4, -aa * 1.4, dSg);
        float pulse = 0.72 + 0.28 * sin(T * 3.1);
        vec3 sc = mix(vec3(0.58, 0.10, 0.055), vec3(1.0, 0.50, 0.18), 0.25 + 0.45 * eye + 0.25 * pulse);
        put(C, A, fillS, sc);
        C += vec3(1.0, 0.36, 0.12) * exp(-length(sg * vec2(1.0, 0.7)) * 9.0) * (0.10 + 0.30 * eye) * gild;
    }

    // ---------------- mouth interior ----------------
    float mawRx = 0.255 + 0.048 * jaw;
    float mawRy = 0.052 + 0.205 * jaw;
    vec2 mawC = vec2(0.0, -0.352 - 0.150 * jaw);
    float dMaw = sdEllipse(q - mawC, vec2(mawRx, mawRy));
    if (jaw > 0.02 && dMaw < aa * 2.0) {
        float fillM = smoothstep(aa * 1.5, -aa * 1.5, dMaw);
        vec2 mr = (q - mawC) / vec2(mawRx, mawRy);
        float rad = length(mr * vec2(1.0, 0.9));
        vec3 mc = mix(vec3(0.050, 0.016, 0.016), vec3(0.42, 0.060, 0.032), smoothstep(0.95, 0.15, rad));
        vec2 th = mr + vec2(0.0, 0.10);
        mc = mix(mc, vec3(0.88, 0.30, 0.10), exp(-dot(th * vec2(1.1, 1.4), th * vec2(1.1, 1.4)) * 2.4) * (0.30 + 0.42 * jaw));
        mc *= 0.82 + 0.20 * sin(mr.y * 16.0 + mr.x * 4.0);
        put(C, A, fillM, mc);
        // tongue
        float tw = sin(T * 6.0) * 0.03;
        vec2 t0 = vec2(0.0, mawC.y + 0.015);
        vec2 t1 = vec2(-0.03 + tw, mawC.y - 0.05);
        vec2 t2 = vec2(0.03 + tw, mawC.y - 0.10);
        vec2 t3 = vec2(-0.015 + tw * 1.4, mawC.y - 0.145);
        float dT = chain4(q, t0, t1, t2, t3, 0.060, 0.036);
        float fillT = smoothstep(aa * 1.4, -aa * 1.4, dT) * smoothstep(aa * 2.0, -aa * 2.0, dMaw + 0.014) * smoothstep(0.12, 0.35, jaw);
        vec3 tc = mix(vec3(0.30, 0.04, 0.03), vec3(0.82, 0.20, 0.12), smoothstep(0.0, -0.045, dT));
        put(C, A, fillT, tc);
    }

    // ---------------- upper fangs and teeth ----------------
    for (int k = 0; k < 2; k++) {
        float s = (k == 0) ? -1.0 : 1.0;
        vec2 f0 = vec2(s * 0.185, -0.292);
        vec2 f1 = vec2(s * (0.196 + 0.022 * jaw), -0.292 - (0.175 + 0.105 * jaw));
        drawTooth(C, A, q, f0, f1, 0.046, 0.005, 1.0, aa, s * 0.012);
        drawTooth(C, A, q, vec2(s * 0.066, -0.292), vec2(s * 0.070, -0.292 - 0.058 - 0.030 * jaw), 0.030, 0.005, 1.0, aa, 0.0);
        drawTooth(C, A, q, vec2(s * 0.292, -0.268), vec2(s * 0.286, -0.268 - 0.050 - 0.022 * jaw), 0.028, 0.005, 1.0, aa, -s * 0.004);
    }

    // ---------------- lower jaw ----------------
    float yj = -0.435 - 0.335 * jaw;
    float dJaw = sdEllipse(q - vec2(0.0, yj), vec2(0.300, 0.116));
    dJaw = smin(dJaw, sdEllipse(q - vec2(0.0, yj - 0.035), vec2(0.215, 0.105)), 0.055);
    if (dJaw < aa * 2.5) {
        float fillJ = smoothstep(aa * 1.5, -aa * 1.5, dJaw);
        float gAmtJ = gild * (0.45 + 0.45 * smoothstep(0.0, 0.30, abs(q.x)));
        float eo;
        vec3 jc = armorColor(q - vec2(0.0, yj), gAmtJ, 1.42, 5.1, aa, eo);
        jc *= 0.72 + 0.35 * smoothstep(yj - 0.10, yj + 0.08, q.y);
        put(C, A, fillJ, jc);
        // wet lower lip line
        float lipD = sdEllipse(q - vec2(0.0, yj), vec2(0.298, 0.114));
        float lip = smoothstep(aa * 2.2, aa * 0.7, abs(lipD + 0.010)) * smoothstep(yj + 0.015, yj + 0.055, q.y);
        put(C, A, lip * 0.85, mix(inkCol * 0.8, goldM(0.82, 0.45, 1.0), gild));
    }
    // lower fangs
    {
        float lo = smoothstep(0.02, 0.25, jaw);
        for (int k = 0; k < 2; k++) {
            float s = (k == 0) ? -1.0 : 1.0;
            drawTooth(C, A, q, vec2(s * 0.130, yj + 0.062), vec2(s * (0.118 - 0.020 * jaw), yj + 0.062 + 0.120 + 0.050 * jaw), 0.040, 0.005, lo, aa, -s * 0.010);
            drawTooth(C, A, q, vec2(s * 0.040, yj + 0.078), vec2(s * 0.041, yj + 0.078 + 0.052 + 0.020 * jaw), 0.026, 0.004, lo, aa, 0.0);
            drawTooth(C, A, q, vec2(s * 0.226, yj + 0.060), vec2(s * 0.222, yj + 0.060 + 0.046 + 0.018 * jaw), 0.025, 0.004, lo, aa, 0.0);
        }
    }

    // ---------------- upper lip line ----------------
    {
        float dLip = chain5(q, vec2(-0.345, -0.280), vec2(-0.155, -0.322), vec2(0.0, -0.300), vec2(0.155, -0.322), vec2(0.345, -0.280), 0.050, 0.050);
        float fillL = smoothstep(aa * 1.5, -aa * 1.5, dLip);
        float coreL = smoothstep(0.0, -0.038, dLip);
        vec3 lc = mix(inkCol, goldM(0.76, 0.30, 1.0), gild * (0.35 + 0.45 * smoothstep(0.25, 0.85, coreL)));
        lc *= 0.72 + 0.32 * coreL;
        put(C, A, fillL, lc);
    }

    // ---------------- nose and nostrils ----------------
    {
        float dNose = sdEllipse(q - vec2(0.0, -0.285), vec2(0.145, 0.070));
        float fillN = smoothstep(aa * 1.5, -aa * 1.5, dNose);
        put(C, A, fillN * 0.55, mix(inkCol * 0.9, goldM(0.62, 0.25, 1.0), gild * 0.45));
        for (int k = 0; k < 2; k++) {
            float s = (k == 0) ? -1.0 : 1.0;
            vec2 nc = vec2(s * 0.108, -0.252);
            vec2 nl = rot(-s * 0.46) * (q - nc);
            float dOut = sdEllipse(nl, vec2(0.066, 0.041));
            float dIn = sdEllipse(rot(-s * 0.46) * (q - nc - vec2(-s * 0.008, 0.004)), vec2(0.039, 0.021));
            vec3 rim = mix(inkCol * 1.2, goldM(0.82, 0.35, 1.0), gild * 0.78);
            put(C, A, smoothstep(aa * 1.4, -aa * 1.4, dOut), rim);
            put(C, A, smoothstep(aa * 1.2, -aa * 1.2, dIn), vec3(0.018, 0.016, 0.015));
            // curling nostril brow
            float dBrow = chain4(q, nc + vec2(-s * 0.10, 0.075), nc + vec2(-s * 0.01, 0.105), nc + vec2(s * 0.07, 0.085), nc + vec2(s * 0.10, 0.045), 0.020, 0.008);
            put(C, A, smoothstep(aa * 1.3, -aa * 1.3, dBrow) * 0.8, mix(inkCol * 0.85, goldM(0.74, 0.35, 1.0), gild * 0.62));
        }
    }

    // ---------------- eyes ----------------
    for (int k = 0; k < 2; k++) {
        float s = (k == 0) ? -1.0 : 1.0;
        vec2 ec = vec2(s * 0.335, 0.225);
        vec2 el = rot(-s * 0.20) * (q - ec);
        float dSock = sdEllipse(el, vec2(0.176, 0.120));
        float fillSock = smoothstep(aa * 1.5, -aa * 1.5, dSock);
        put(C, A, fillSock, mix(vec3(0.020, 0.018, 0.017), vec3(0.070, 0.050, 0.032), smoothstep(0.06, -0.04, dSock) * 0.75));
        float dEye = sdEllipse(el, vec2(0.128, 0.078));
        float halo = exp(-max(dEye, 0.0) * 16.0);
        C += vec3(1.0, 0.68, 0.22) * halo * (0.10 + 0.78 * eye) * (0.7 + 0.3 * sin(T * 9.0 + s));
        if (dEye < aa * 2.5) {
            float fe = smoothstep(aa * 1.4, -aa * 1.4, dEye);
            vec2 ir = el / vec2(0.128, 0.078);
            float rlen = length(ir);
            float ang = atan(ir.y, ir.x);
            vec3 irisCol = mix(vec3(0.15, 0.09, 0.035), vec3(0.90, 0.60, 0.16), eye);
            irisCol = mix(irisCol, mix(vec3(0.42, 0.25, 0.07), vec3(1.0, 0.90, 0.48), eye), smoothstep(1.0, 0.22, rlen));
            irisCol *= 0.82 + 0.20 * sin(ang * 17.0 + sin(T * 2.2) * 2.0 + rlen * 9.0);
            // black rim
            float rim = smoothstep(0.84, 1.0, rlen);
            // vertical slit pupil
            vec2 pw = q - ec - vec2(-s * 0.014, 0.0);
            float dPup = sdEllipse(pw, vec2(0.024 + 0.006 * (1.0 - eye), 0.070));
            float pup = smoothstep(aa * 1.1, -aa * 1.1, dPup);
            // dark eyeliner outline
            vec3 col = mix(irisCol, vec3(0.016, 0.014, 0.013), max(pup, rim));
            // highlights
            vec2 hl1 = q - ec - vec2(-s * 0.040, 0.036 + 0.006 * sin(T * 2.4));
            float h1 = smoothstep(0.030, 0.008, length(hl1 * vec2(1.0, 1.3)));
            col = mix(col, vec3(1.0, 0.975, 0.90), h1 * (0.58 + 0.40 * eye));
            vec2 hl2 = q - ec - vec2(s * 0.045, -0.022);
            col = mix(col, vec3(1.0, 0.86, 0.55), smoothstep(0.018, 0.003, length(hl2)) * 0.55 * eye);
            put(C, A, fe, col);
            C += vec3(1.0, 0.60, 0.16) * fe * eye * (0.10 + 0.24 * pow(max(0.0, 1.0 - rlen), 2.0)) * (1.0 - 0.92 * pup);
        }
    }

    // ---------------- flame brows ----------------
    for (int k = 0; k < 2; k++) {
        float s = (k == 0) ? -1.0 : 1.0;
        float wb = sin(T * 3.0 + s * 1.3);
        vec2 b0 = vec2(s * 0.085, 0.355), b1 = vec2(s * 0.265, 0.442), b2 = vec2(s * 0.495, 0.432 + 0.010 * wb), b3 = vec2(s * 0.715, 0.548 + 0.050 * wb);
        drawLock(C, A, q, b0, b1, b2, b3, 0.064, 0.015, inkCol * 0.92, goldM(0.8, 0.35, 1.0), gild * 0.68, aa, 31.0 + s * 2.0);
        vec2 c0 = vec2(s * 0.45, 0.425), c1 = vec2(s * 0.68, 0.475), c2 = vec2(s * 0.89, 0.505 + 0.045 * sin(T * 3.3 + s)), c3 = vec2(s * 1.035, 0.615 + 0.060 * sin(T * 3.05 + 1.0 + s));
        drawLock(C, A, q, c0, c1, c2, c3, 0.042, 0.010, inkCol, goldM(0.84, 0.4, 1.0), gild * 0.58, aa, 41.0 + s * 1.9);
    }

    // ---------------- flowing beard under the jaw ----------------
    for (int i = 0; i < 5; i++) {
        float fi = float(i);
        float x0 = -0.165 + 0.0825 * fi;
        float sw = sin(T * 3.05 + fi * 1.1 + 0.2);
        float sw2 = sin(T * 4.1 + fi * 0.75 + 1.0);
        vec2 a = vec2(x0, yj - 0.055);
        vec2 b = vec2(x0 * 1.30 + 0.020 * sw, yj - 0.185);
        vec2 c = vec2(x0 * 1.70 + 0.050 * sw2, yj - 0.325);
        vec2 d = vec2(x0 * 2.10 + 0.085 * sw, max(-1.34, yj - 0.455 - 0.07 * abs(x0) / 0.16 + 0.030 * sw2));
        drawLock(C, A, q, a, b, c, d, 0.052, 0.014, inkCol, goldM(0.82, 0.35, 1.0), gild * 0.46, aa, 61.0 + fi * 2.4);
    }

    // ---------------- long whiskers ----------------
    for (int k = 0; k < 2; k++) {
        float s = (k == 0) ? -1.0 : 1.0;
        float swA = sin(T * 2.90 + 0.3 * s), swB = sin(T * 3.50 + 1.2 + 0.4 * s), swC = sin(T * 2.45 + 2.0 + 0.3 * s);
        vec2 w0 = vec2(s * 0.275, -0.228);
        vec2 w1 = vec2(s * (0.540 + 0.030 * swB), -0.245 + 0.055 * swA);
        vec2 w2 = vec2(s * (0.850 + 0.040 * swA), -0.445 + 0.095 * swB);
        vec2 w3 = vec2(s * (1.080 + 0.040 * swB), -0.320 + 0.125 * swC);
        vec2 w4 = vec2(s * (1.155 + 0.055 * swA), -0.045 + 0.145 * swA);
        float dW = chain5(q, w0, w1, w2, w3, w4, 0.041, 0.0075);
        if (dW < aa * 8.0 + 0.02) {
            float fillW = smoothstep(aa * 1.5, -aa * 1.5, dW);
            float coreW = smoothstep(0.0, -0.022, dW);
            vec3 inkW = mix(vec3(0.035, 0.032, 0.030), vec3(0.17, 0.135, 0.09), 0.35 + 0.45 * coreW);
            vec3 goldW = goldM(0.62 + 0.36 * coreW, 0.30 + 0.40 * coreW * coreW, 1.0);
            vec3 wc = mix(inkW, goldW, gild * 0.88);
            wc *= 0.78 + 0.30 * coreW;
            wc += vec3(0.22, 0.15, 0.05) * coreW * coreW * 0.35;
            put(C, A, fillW * 0.97, wc);
        }
    }

    // top crown wisps between the antlers
    for (int k = 0; k < 2; k++) {
        float s = (k == 0) ? -1.0 : 1.0;
        float wv = sin(T * 3.2 + s * 1.1 + 0.6);
        vec2 a = vec2(s * 0.08, 0.56), b = vec2(s * 0.14, 0.72), c = vec2(s * 0.19, 0.88 + 0.02 * wv), d = vec2(s * 0.27, 0.99 + 0.04 * wv);
        drawLock(C, A, q, a, b, c, d, 0.048, 0.012, inkCol, gGold, gild * 0.55, aa, 71.0 + s);
    }

    return vec4(C, clamp(A, 0.0, 1.0));
}

// ===========================================================================
// PROFILE DRAGON HEAD (used for flight, enso formation and side tracking)
// local coords: +x toward the snout, +y up
// ===========================================================================
vec4 headSide(vec2 q) {
    float T = uT;
    float jaw = clamp(uJaw, 0.0, 1.0);
    float eye = clamp(uEye, 0.0, 1.0);
    float gild = clamp(uGild, 0.0, 1.0);
    float aa = uAA;
    vec3 C = vec3(0.0); float A = 0.0;
    vec3 inkCol = vec3(0.040, 0.036, 0.033);
    vec3 gGold = goldM(0.78, 0.32, 1.0);

    // aura
    float dAura = sdEllipse(q - vec2(0.05, 0.14), vec2(0.86, 0.72));
    C += vec3(0.050, 0.042, 0.035) * exp(-max(dAura, 0.0) * 3.6) * 0.48;
    C += vec3(0.30, 0.20, 0.07) * exp(-dot((q - vec2(0.24, 0.26)) * vec2(1.0, 1.2), (q - vec2(0.24, 0.26)) * vec2(1.0, 1.2)) * 2.0) * (0.04 + 0.18 * eye);

    // hinge of the jaw
    vec2 hinge = vec2(-0.02, -0.06);
    float ang = -jaw * 0.36;
    vec2 qj = rot(-ang) * (q - hinge) + hinge;

    // ---------------- mane flowing backward ----------------
    const vec2 S0[5] = vec2[5](vec2(-0.12, 0.44), vec2(-0.25, 0.34), vec2(-0.28, 0.18), vec2(-0.25, 0.02), vec2(-0.15, -0.08));
    const vec2 S1[5] = vec2[5](vec2(-0.38, 0.72), vec2(-0.55, 0.52), vec2(-0.60, 0.22), vec2(-0.52, -0.08), vec2(-0.38, -0.28));
    const vec2 S2[5] = vec2[5](vec2(-0.66, 0.84), vec2(-0.85, 0.54), vec2(-0.88, 0.10), vec2(-0.75, -0.30), vec2(-0.55, -0.52));
    const vec2 S3[5] = vec2[5](vec2(-0.94, 0.80), vec2(-1.08, 0.44), vec2(-1.10, -0.06), vec2(-0.96, -0.46), vec2(-0.70, -0.74));
    for (int i = 4; i >= 0; i--) {
        float fi = float(i);
        float sw1 = sin(T * 2.75 + fi * 1.3 + 0.5);
        float sw2 = sin(T * 3.70 + fi * 0.85 + 1.5);
        vec2 a = S0[i];
        vec2 b = S1[i] + vec2(0.0, 0.026 * sw1);
        vec2 c = S2[i] + vec2(-0.030 * sw2, 0.050 * sw1);
        vec2 d = S3[i] + vec2(-0.050 * sw1 - 0.022 * sw2, 0.085 * sw1 + 0.028 * sin(T * 4.2 + fi * 2.0));
        drawLock(C, A, q, a, b, c, d, 0.090 - 0.007 * fi, 0.015, inkCol, gGold, gild * (0.40 - 0.03 * fi), aa, 81.0 + fi * 2.9);
    }

    // ---------------- golden antler ----------------
    drawGoldChain(C, A, q, vec2(-0.02, 0.46), vec2(-0.22, 0.71), vec2(-0.44, 0.88), vec2(-0.66, 1.00), 0.088, 0.020, gild, aa, 3.3, 0.30);
    drawGoldChain(C, A, q, vec2(-0.22, 0.71), vec2(-0.09, 0.93), vec2(0.04, 1.02), vec2(0.10, 1.07), 0.050, 0.012, gild, aa, 6.1, 0.20);
    drawGoldChain(C, A, q, vec2(-0.44, 0.88), vec2(-0.62, 0.80), vec2(-0.76, 0.82), vec2(-0.86, 0.90), 0.040, 0.011, gild, aa, 8.2, 0.15);
    drawGoldChain(C, A, q, vec2(-0.11, 0.61), vec2(-0.02, 0.74), vec2(0.02, 0.86), vec2(-0.01, 0.95), 0.036, 0.010, gild, aa, 10.3, 0.10);

    // ---------------- ear ----------------
    {
        vec2 eq = rot(0.95) * (q - vec2(-0.17, 0.30));
        float dEar = sdEllipse(eq, vec2(0.135, 0.058));
        if (dEar < aa * 2.0) {
            put(C, A, smoothstep(aa * 1.4, -aa * 1.4, dEar), mix(inkCol * 1.1, goldM(0.7, 0.25, 1.0), gild * 0.6));
            float dIn = sdEllipse(eq - vec2(0.025, 0.0), vec2(0.082, 0.026));
            put(C, A, smoothstep(aa * 1.2, -aa * 1.2, dIn) * 0.7, vec3(0.03, 0.026, 0.023));
        }
    }

    // ---------------- head mass ----------------
    float dHead = sdEllipse(q - vec2(-0.04, 0.20), vec2(0.34, 0.28));
    dHead = smin(dHead, sdEllipse(q - vec2(0.16, 0.27), vec2(0.24, 0.21)), 0.10);
    dHead = smin(dHead, sdEllipse(rot(-0.05) * (q - vec2(0.48, 0.10)), vec2(0.34, 0.155)), 0.10);
    dHead = smin(dHead, sdEllipse(q - vec2(0.83, 0.115), vec2(0.165, 0.135)), 0.09);
    dHead = smin(dHead, sdEllipse(q - vec2(0.04, -0.02), vec2(0.27, 0.22)), 0.10);
    dHead = smin(dHead, sdEllipse(rot(-0.04) * (q - vec2(0.50, -0.045)), vec2(0.38, 0.085)), 0.08);
    if (dHead < aa * 2.5) {
        float fillH = smoothstep(aa * 1.5, -aa * 1.5, dHead);
        float goldZone = smoothstep(0.06, 0.42, (q.y - 0.12) * 1.55 - (q.x - 0.45) * 0.55 + 0.10 * (fbm3(q * 5.0 + 3.0) - 0.5) * 2.0 + 0.22);
        float gym = (q.y - 0.25 - 0.20 * q.x) / 0.10;
        goldZone *= 1.0 - 0.55 * exp(-gym * gym) * smoothstep(0.75, 0.25, q.x);
        float eo;
        vec3 acol = armorColor(q, gild * goldZone, 1.05, 3.7, aa, eo);
        acol *= 0.76 + 0.32 * smoothstep(-0.22, 0.30, q.y);
        put(C, A, fillH, acol);
        // dark markings on the muzzle
        float wrCoord = (q.x * 0.9 + 0.6 * (q.y - 0.10) + 0.03 * sin(q.y * 14.0)) / 0.085;
        float wl = 1.0 - smoothstep(0.0, 0.09, min(fract(wrCoord), 1.0 - fract(wrCoord)));
        float wmask = smoothstep(0.90, 0.80, q.x) * smoothstep(0.16, 0.26, q.x) * smoothstep(-0.02, 0.02, q.y) * smoothstep(0.18, 0.12, q.y);
        put(C, A, fillH * wl * wmask * 0.42, vec3(0.02, 0.018, 0.016));
    }

    // ---------------- maw ----------------
    float mawRx = 0.385;
    float mawRy = 0.052 + 0.165 * jaw;
    vec2 mawC = vec2(0.45, -0.105 - 0.145 * jaw);
    float dMaw = sdEllipse(rot(-0.10 * jaw) * (q - mawC), vec2(mawRx, mawRy));
    if (jaw > 0.02 && dMaw < aa * 2.0) {
        float fillM = smoothstep(aa * 1.5, -aa * 1.5, dMaw);
        vec2 mr = (q - mawC) / vec2(mawRx, mawRy);
        vec3 mc = mix(vec3(0.050, 0.016, 0.016), vec3(0.42, 0.060, 0.032), smoothstep(1.0, 0.15, length(mr * vec2(0.85, 0.9))));
        vec2 th = mr + vec2(0.55, 0.10);
        mc = mix(mc, vec3(0.88, 0.30, 0.10), exp(-dot(th * vec2(0.9, 1.4), th * vec2(0.9, 1.4)) * 2.2) * (0.30 + 0.42 * jaw));
        put(C, A, fillM, mc);
        float tw = sin(T * 5.6) * 0.035;
        vec2 t0 = vec2(0.22, -0.10 - 0.22 * jaw);
        vec2 t1 = vec2(0.42, -0.13 - 0.27 * jaw + tw);
        vec2 t2 = vec2(0.62, -0.14 - 0.30 * jaw - tw);
        vec2 t3 = vec2(0.76, -0.11 - 0.24 * jaw + tw * 0.6);
        float dT = chain4(q, t0, t1, t2, t3, 0.055, 0.030);
        float fillT = smoothstep(aa * 1.4, -aa * 1.4, dT) * smoothstep(aa * 2.0, -aa * 2.0, dMaw + 0.014) * smoothstep(0.12, 0.35, jaw);
        vec3 tc = mix(vec3(0.30, 0.04, 0.03), vec3(0.82, 0.20, 0.12), smoothstep(0.0, -0.04, dT));
        put(C, A, fillT, tc);
    }

    // ---------------- upper fangs and teeth ----------------
    for (int i = 0; i < 2; i++) {
        float x = (i == 0) ? 0.60 : 0.75;
        vec2 a = vec2(x, -0.036);
        vec2 b = vec2(x + 0.022 + 0.014 * jaw, -0.036 - (0.170 + 0.085 * jaw));
        drawTooth(C, A, q, a, b, 0.044, 0.005, 1.0, aa, 0.010);
    }
    drawTooth(C, A, q, vec2(0.48, -0.045), vec2(0.487, -0.045 - 0.060 - 0.030 * jaw), 0.029, 0.005, 1.0, aa, 0.0);
    drawTooth(C, A, q, vec2(0.54, -0.040), vec2(0.546, -0.040 - 0.050 - 0.025 * jaw), 0.026, 0.004, 1.0, aa, 0.0);
    drawTooth(C, A, q, vec2(0.68, -0.026), vec2(0.688, -0.026 - 0.052 - 0.025 * jaw), 0.026, 0.004, 1.0, aa, 0.0);
    drawTooth(C, A, q, vec2(0.83, -0.015), vec2(0.835, -0.015 - 0.055 - 0.020 * jaw), 0.026, 0.004, 1.0, aa, 0.0);

    // ---------------- lower jaw (transformed to jaw space) ----------------
    float dJaw = sdEllipse(qj - vec2(0.38, -0.145), vec2(0.43, 0.095));
    dJaw = smin(dJaw, sdEllipse(qj - vec2(0.62, -0.170), vec2(0.165, 0.085)), 0.055);
    if (dJaw < aa * 2.5) {
        float fillJ = smoothstep(aa * 1.5, -aa * 1.5, dJaw);
        float gAmtJ = gild * (0.38 + 0.50 * smoothstep(0.05, 0.45, qj.x - 0.20));
        float eo;
        vec3 jc = armorColor(qj - vec2(0.38, -0.145), gAmtJ, 1.38, 6.3, aa, eo);
        jc *= 0.70 + 0.38 * smoothstep(-0.28, -0.04, qj.y);
        put(C, A, fillJ, jc);
        float lipD = sdEllipse(qj - vec2(0.38, -0.145), vec2(0.428, 0.094));
        float lip = smoothstep(aa * 2.2, aa * 0.7, abs(lipD + 0.010)) * smoothstep(-0.155, -0.105, qj.y);
        put(C, A, lip * 0.85, mix(inkCol * 0.8, goldM(0.82, 0.45, 1.0), gild));
    }
    // lower fangs in jaw space then rotated back
    {
        float lo = smoothstep(0.02, 0.25, jaw);
        for (int i = 0; i < 2; i++) {
            float x = (i == 0) ? 0.44 : 0.57;
            vec2 la = vec2(x, -0.078);
            vec2 lb = vec2(x - 0.016 - 0.014 * jaw, -0.078 + 0.125 + 0.045 * jaw);
            vec2 wa = rot(ang) * (la - hinge) + hinge;
            vec2 wb = rot(ang) * (lb - hinge) + hinge;
            drawTooth(C, A, q, wa, wb, 0.038, 0.005, lo, aa, (i == 0) ? 0.008 : 0.004);
        }
        drawTooth(C, A, q, rot(ang) * (vec2(0.65, -0.090) - hinge) + hinge, rot(ang) * (vec2(0.648, -0.090 + 0.060 + 0.02 * jaw) - hinge) + hinge, 0.026, 0.004, lo, aa, 0.0);
        drawTooth(C, A, q, rot(ang) * (vec2(0.50, -0.086) - hinge) + hinge, rot(ang) * (vec2(0.499, -0.086 + 0.050 + 0.015 * jaw) - hinge) + hinge, 0.023, 0.004, lo, aa, 0.0);
    }

    // ---------------- upper lip line ----------------
    {
        float dLip = chain4(q, vec2(0.14, -0.030), vec2(0.38, -0.075), vec2(0.64, -0.062), vec2(0.86, -0.025), 0.060, 0.045);
        float fillL = smoothstep(aa * 1.5, -aa * 1.5, dLip);
        float coreL = smoothstep(0.0, -0.040, dLip);
        vec3 lc = mix(inkCol, goldM(0.76, 0.30, 1.0), gild * (0.32 + 0.48 * coreL));
        lc *= 0.72 + 0.32 * coreL;
        put(C, A, fillL, lc);
    }

    // ---------------- nose and nostril ----------------
    {
        vec2 nc = vec2(0.925, 0.130);
        vec2 nl = rot(0.5) * (q - nc);
        float dOut = sdEllipse(nl, vec2(0.060, 0.038));
        float dIn = sdEllipse(rot(0.5) * (q - nc - vec2(0.008, -0.003)), vec2(0.035, 0.019));
        put(C, A, smoothstep(aa * 1.4, -aa * 1.4, dOut), mix(inkCol * 1.2, goldM(0.82, 0.35, 1.0), gild * 0.76));
        put(C, A, smoothstep(aa * 1.2, -aa * 1.2, dIn), vec3(0.018, 0.016, 0.015));
        float dBrow = chain4(q, vec2(0.83, 0.195), vec2(0.92, 0.225), vec2(1.00, 0.205), vec2(1.02, 0.160), 0.022, 0.008);
        put(C, A, smoothstep(aa * 1.3, -aa * 1.3, dBrow) * 0.8, mix(inkCol * 0.85, goldM(0.74, 0.35, 1.0), gild * 0.60));
    }

    // ---------------- eye ----------------
    {
        vec2 ec = vec2(0.235, 0.275);
        vec2 el = rot(0.13) * (q - ec);
        float dSock = sdEllipse(el, vec2(0.165, 0.112));
        put(C, A, smoothstep(aa * 1.5, -aa * 1.5, dSock), mix(vec3(0.020, 0.018, 0.017), vec3(0.070, 0.050, 0.032), smoothstep(0.06, -0.04, dSock) * 0.75));
        float dEye = sdEllipse(el, vec2(0.118, 0.070));
        float halo = exp(-max(dEye, 0.0) * 17.0);
        C += vec3(1.0, 0.68, 0.22) * halo * (0.10 + 0.76 * eye) * (0.7 + 0.3 * sin(T * 9.0));
        if (dEye < aa * 2.5) {
            float fe = smoothstep(aa * 1.4, -aa * 1.4, dEye);
            vec2 ir = el / vec2(0.118, 0.070);
            float rlen = length(ir);
            float ang = atan(ir.y, ir.x);
            vec3 irisCol = mix(vec3(0.15, 0.09, 0.035), vec3(0.90, 0.60, 0.16), eye);
            irisCol = mix(irisCol, mix(vec3(0.42, 0.25, 0.07), vec3(1.0, 0.90, 0.48), eye), smoothstep(1.0, 0.22, rlen));
            irisCol *= 0.82 + 0.20 * sin(ang * 17.0 + sin(T * 2.2) * 2.0 + rlen * 9.0);
            float rim = smoothstep(0.84, 1.0, rlen);
            vec2 pw = q - ec - vec2(0.030, 0.002);
            float dPup = sdEllipse(pw, vec2(0.062 + 0.008 * (1.0 - eye), 0.023));
            float pup = smoothstep(aa * 1.1, -aa * 1.1, dPup);
            vec3 col = mix(irisCol, vec3(0.016, 0.014, 0.013), max(pup, rim));
            vec2 hl1 = q - ec - vec2(0.012, 0.032 + 0.006 * sin(T * 2.4));
            float h1 = smoothstep(0.027, 0.007, length(hl1 * vec2(1.1, 1.25)));
            col = mix(col, vec3(1.0, 0.975, 0.90), h1 * (0.58 + 0.40 * eye));
            put(C, A, fe, col);
            C += vec3(1.0, 0.60, 0.16) * fe * eye * (0.10 + 0.24 * pow(max(0.0, 1.0 - rlen), 2.0)) * (1.0 - 0.92 * pup);
        }
    }

    // ---------------- flame brow ----------------
    {
        float wb = sin(T * 2.95 + 0.4);
        vec2 b0 = vec2(-0.02, 0.375), b1 = vec2(0.205, 0.455), b2 = vec2(0.455, 0.445 + 0.010 * wb), b3 = vec2(0.665, 0.560 + 0.052 * wb);
        drawLock(C, A, q, b0, b1, b2, b3, 0.064, 0.014, inkCol * 0.92, goldM(0.8, 0.35, 1.0), gild * 0.66, aa, 93.0);
        vec2 c0 = vec2(0.43, 0.44), c1 = vec2(0.65, 0.49), c2 = vec2(0.86, 0.54 + 0.045 * sin(T * 3.3)), c3 = vec2(1.00, 0.66 + 0.06 * sin(T * 3.05 + 1.0));
        drawLock(C, A, q, c0, c1, c2, c3, 0.040, 0.010, inkCol, goldM(0.84, 0.4, 1.0), gild * 0.56, aa, 96.0);
    }

    // ---------------- cheek mane lock (in front of shoulder) ----------------
    {
        float wm = sin(T * 2.8 + 1.2);
        vec2 a = vec2(0.06, 0.14), b = vec2(0.15, -0.08), c = vec2(0.18, -0.33 + 0.03 * wm), d = vec2(0.10, -0.56 + 0.06 * wm);
        drawLock(C, A, q, a, b, c, d, 0.070, 0.018, inkCol, gGold, gild * 0.42, aa, 99.0);
    }

    // ---------------- beard ----------------
    for (int i = 0; i < 3; i++) {
        float fi = float(i);
        float sw = sin(T * 3.0 + fi * 1.25 + 0.4);
        vec2 la = vec2(0.40 + 0.115 * fi, -0.215 + 0.012 * fi);
        vec2 lb = vec2(0.36 + 0.12 * fi, -0.43 + 0.01 * fi + 0.03 * sw);
        vec2 lc = vec2(0.26 + 0.13 * fi + 0.03 * sw, -0.64 + 0.02 * fi);
        vec2 ld = vec2(0.17 + 0.13 * fi + 0.05 * sw, -0.82 + 0.03 * fi + 0.025 * sin(T * 4.0 + fi));
        vec2 wa = rot(ang) * (la - hinge) + hinge;
        vec2 wb = rot(ang) * (lb - hinge) + hinge;
        vec2 wc = rot(ang * 0.7) * (lc - hinge) + hinge;
        vec2 wd = rot(ang * 0.45) * (ld - hinge) + hinge;
        drawLock(C, A, q, wa, wb, wc, wd, 0.052, 0.014, inkCol, goldM(0.82, 0.35, 1.0), gild * 0.44, aa, 111.0 + fi * 2.2);
    }

    // ---------------- whiskers ----------------
    {
        float swA = sin(T * 2.9), swB = sin(T * 3.5 + 0.8), swC = sin(T * 2.45 + 1.9);
        vec2 w0 = vec2(0.885, 0.020);
        vec2 w1 = vec2(1.035, -0.060 + 0.050 * swA);
        vec2 w2 = vec2(1.195, -0.225 + 0.085 * swB);
        vec2 w3 = vec2(1.125, -0.405 + 0.110 * swC);
        vec2 w4 = vec2(1.235, -0.520 + 0.125 * swA);
        float dW = chain5(q, w0, w1, w2, w3, w4, 0.040, 0.007);
        if (dW < aa * 8.0 + 0.02) {
            float fillW = smoothstep(aa * 1.5, -aa * 1.5, dW);
            float coreW = smoothstep(0.0, -0.020, dW);
            vec3 inkW = mix(vec3(0.035, 0.032, 0.030), vec3(0.17, 0.135, 0.09), 0.35 + 0.45 * coreW);
            vec3 goldW = goldM(0.62 + 0.36 * coreW, 0.30 + 0.40 * coreW * coreW, 1.0);
            vec3 wc = mix(inkW, goldW, gild * 0.88);
            wc *= 0.78 + 0.30 * coreW;
            put(C, A, fillW * 0.97, wc);
        }
        // secondary barbel curling back under the jaw
        vec2 u0 = vec2(0.83, -0.085);
        vec2 u1 = vec2(0.985, -0.200 + 0.03 * swB);
        vec2 u2 = vec2(1.045, -0.360 + 0.05 * swC);
        vec2 u3 = vec2(0.975, -0.505 + 0.06 * swA);
        vec2 u4 = vec2(0.865, -0.570 + 0.07 * swB);
        float dU = chain5(q, u0, u1, u2, u3, u4, 0.030, 0.006);
        if (dU < aa * 6.0 + 0.018) {
            float fillU = smoothstep(aa * 1.5, -aa * 1.5, dU);
            float coreU = smoothstep(0.0, -0.016, dU);
            vec3 wc = mix(mix(vec3(0.04, 0.036, 0.032), vec3(0.17, 0.13, 0.09), 0.4 + 0.4 * coreU),
                          goldM(0.64 + 0.30 * coreU, 0.30 + 0.35 * coreU * coreU, 1.0), gild * 0.82);
            put(C, A, fillU * 0.92, wc);
        }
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
