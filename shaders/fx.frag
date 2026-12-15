uniform vec2 uRes;
uniform float uT;
uniform float uLayer;
out vec4 fragColor;

// premultiplied "over" helper
void over(inout vec3 c, inout float a, vec3 col, float al) {
    c = col * al + c * (1.0 - al);
    a = al + a * (1.0 - al);
}

// ===========================================================================
// ACT I — the falling ink drop, crown splash, droplets and water ripples
// ===========================================================================
vec4 act1Fx(vec2 p, float t) {
    vec2 c = vec2(1920.0, 1180.0);
    float z = 1.0 + 0.115 * smoothstep(0.0, 2.65, t);
    vec2 q = c + (p - c) / z;
    vec3 oc = vec3(0.0); float oa = 0.0;

    // ---------------- falling drop ----------------
    if (t > 0.02 && t < 1.46) {
        float grow = smoothstep(0.02, 0.42, t);
        float hover = 1.0 + 0.025 * sin(t * 3.4);
        float fallP = clamp((t - 0.92) / 0.50, 0.0, 1.0);
        float dropY = 1512.0 + 7.0 * sin(t * 2.6) - 332.0 * pow(fallP, 1.85);
        float rx = 116.0 * grow * hover * (1.0 - 0.075 * fallP);
        float ry = 116.0 * grow * hover * (1.0 + 0.19 * fallP);
        vec2 dc = vec2(1920.0, dropY);
        vec2 rel = (q - dc) / vec2(rx, ry);
        float dist = length(rel);
        float sd = (dist - 1.0) * min(rx, ry); // ~px signed distance
        float present = grow * (1.0 - smoothstep(1.415, 1.455, t));

        // trailing ink veil while falling
        if (fallP > 0.02) {
            float trailW = rx * 0.75 * (1.0 - 0.55 * fallP);
            float ty = q.y - (dropY + ry * 0.6);
            float tw = smoothstep(trailW, 0.0, abs(q.x - 1920.0 + 8.0 * sin(ty * 0.03))) * smoothstep(-10.0, 20.0, ty) * exp(-max(ty, 0.0) / (150.0 * fallP));
            over(oc, oa, vec3(0.05, 0.045, 0.04), tw * 0.35 * fallP * present);
        }
        // soft wet aura
        if (sd < 110.0) {
            float aura = exp(-max(sd, 0.0) / 30.0) * 0.18 * present;
            over(oc, oa, vec3(0.30, 0.23, 0.17), aura);
            // body
            if (sd < 3.0) {
                float bodyA = smoothstep(2.4, -2.4, sd) * present;
                float edge = smoothstep(-26.0, 1.5, sd);
                float swirl = fbm3(rel * 2.1 + vec2(1.7, 3.2));
                vec3 bodyC = mix(vec3(0.030, 0.027, 0.025), vec3(0.16, 0.115, 0.070), 0.35 * edge + 0.30 * (swirl - 0.5));
                over(oc, oa, bodyC, bodyA);
                // warm bounce light on lower right rim
                float rimA = smoothstep(0.90, 0.985, dist) * smoothstep(-2.0, -26.0, sd) * smoothstep(2.0, 10.0, dot(rel / max(dist, 1e-4), vec2(0.55, -0.83)));
                over(oc, oa, vec3(0.72, 0.52, 0.27), rimA * 0.55 * present);
                // cool-white specular highlights upper-left
                vec2 u = rel;
                float h1 = length((u - vec2(-0.36, 0.42)) / vec2(0.25, 0.135));
                float h2 = length((u - vec2(-0.12, 0.62)) / vec2(0.075, 0.045));
                float h3 = length((u - vec2(0.30, -0.30)) / vec2(0.16, 0.055));
                float hl = smoothstep(1.0, 0.25, h1) * 0.82 + smoothstep(1.0, 0.3, h2) * 0.65 + smoothstep(1.0, 0.2, h3) * 0.24;
                over(oc, oa, vec3(0.98, 0.95, 0.88), clamp(hl, 0.0, 0.92) * present * smoothstep(0.0, 0.25, grow));
            }
        }
    }

    // ---------------- impact and aftermath ----------------
    float tp = t - 1.42;
    if (tp > 0.0 && tp < 1.05) {
        vec2 d = q - c;
        // concentric ripples spreading on the water plane
        {
            float rr = length(vec2(d.x / 3.05, d.y));
            float ang = atan(d.y * 3.05, d.x);
            for (int k = 0; k < 3; k++) {
                float fk = float(k);
                float baseR = 44.0 + 510.0 * pow(tp, 0.62);
                float R = baseR * (1.0 + 0.34 * fk);
                float wob = 1.0 + 0.008 * sin(ang * 7.0 + fk * 2.1 + tp * 4.0);
                float w = 3.0 + 2.0 * fk + 5.0 * exp(-tp * 6.0);
                float line = smoothstep(w, 0.0, abs(rr * wob - R));
                float broken = 0.58 + 0.42 * smoothstep(0.20, 0.75, 0.5 + 0.5 * sin(ang * (7.0 + fk * 3.0) + fk * 1.7 + 0.8 * sin(ang * 4.0)));
                float fade = exp(-tp * (1.55 + 0.32 * fk)) * smoothstep(0.0, 0.05, tp);
                float a = line * broken * fade * (0.34 - 0.075 * fk);
                over(oc, oa, mix(vec3(0.14, 0.115, 0.095), vec3(0.36, 0.30, 0.23), 0.45), a);
            }
            // dark reflective pool right under the impact
            float pool = exp(-dot(d / vec2(360.0, 120.0), d / vec2(360.0, 120.0)) * 1.2) * exp(-tp * 1.6);
            over(oc, oa, vec3(0.50, 0.42, 0.33), pool * 0.14 * smoothstep(0.0, 0.6, tp));
        }
        // crown splash : a ring of slender ink spires rising from the impact ellipse
        float env = smoothstep(0.0, 0.045, tp) * (1.0 - smoothstep(0.34, 0.80, tp));
        if (env > 0.002 && d.y > -90.0 && d.y < 760.0 && abs(d.x) < 1150.0) {
            float R0 = 118.0 + 250.0 * pow(tp, 0.62);
            for (int k = 0; k < 18; k++) {
                float fk = float(k);
                float uA = (fk + 0.5) / 18.0;
                float ang = mix(-0.10, PI + 0.10, uA);
                vec2 base = vec2(R0 * 1.62 * cos(ang), R0 * 0.52 * sin(ang));
                float hN = 0.50 + 0.50 * abs(sin(fk * 2.17 + 1.3) * sin(fk * 0.93 + 0.4) + 0.25);
                float height = env * (100.0 + 200.0 * hN) * (0.62 + 0.38 * sin(ang)) * (0.80 + 0.20 * sin(tp * 9.0 + fk * 1.3));
                float outX = cos(ang) * (18.0 + 44.0 * pow(tp, 0.6)) + 16.0 * sin(fk * 1.7 + tp * 7.0);
                vec2 B = base + vec2(0.0, height);
                vec2 M = mix(base, B, 0.56) + vec2(outX, 0.0);
                float wB = (12.0 + 5.0 * hN) * (1.0 - 0.35 * tp);
                float sdv = min(sdCapsule(d, base, M, wB, wB * 0.52), sdCapsule(d, M, B, wB * 0.52, 2.2));
                float spikeA = smoothstep(2.2, -2.2, sdv) * (0.82 + 0.18 * fbm3(d * 0.05 + tp + fk));
                vec3 scol = mix(vec3(0.032, 0.029, 0.026), vec3(0.18, 0.14, 0.095), 0.20 + 0.34 * smoothstep(0.0, 0.8, (d.y - base.y) / max(height, 1.0)));
                over(oc, oa, scol, clamp(spikeA, 0.0, 0.95) * env);
                float bd = length(d - B) / (5.5 + 4.5 * hN * (1.0 - 0.25 * tp));
                over(oc, oa, vec3(0.038, 0.034, 0.031), smoothstep(1.05, 0.72, bd) * env * 0.92);
            }
            // wet crown rim : the crown's base ellipse and an inner echo
            vec2 e = vec2(d.x / (R0 * 1.62), d.y / (R0 * 0.52));
            float rE = length(e);
            float front2 = (e.y < 0.16) ? 1.0 : 0.42;
            float arc = smoothstep(0.085, 0.02, abs(rE - 1.0)) * front2;
            float arcWob = 0.80 + 0.20 * vnoise(vec2(atan(e.y, e.x) * 9.0, tp * 6.0));
            over(oc, oa, vec3(0.032, 0.029, 0.026), arc * env * arcWob * 0.95);
            float arc2 = smoothstep(0.05, 0.012, abs(rE - (0.70 - 0.10 * tp))) * smoothstep(0.42, 0.08, abs(e.y));
            over(oc, oa, vec3(0.09, 0.075, 0.06), arc2 * env * 0.50);
        }
        // inner rebound jet + droplets
        {
            float jetH = 220.0 * pow(sin(clamp(tp / 0.52, 0.0, 1.0) * PI), 0.85) * (1.0 - smoothstep(0.40, 0.52, tp));
            if (jetH > 4.0 && abs(d.x) < 60.0 && d.y > -20.0 && d.y < jetH + 40.0) {
                float wj = mix(24.0, 4.0, clamp(d.y / max(jetH, 1.0), 0.0, 1.0));
                float jx = d.x - 7.0 * sin(d.y * 0.035 + tp * 8.0);
                float ja = smoothstep(wj, wj * 0.35, abs(jx)) * smoothstep(jetH + 8.0, jetH - 26.0, d.y) * smoothstep(-12.0, 8.0, d.y);
                over(oc, oa, vec3(0.05, 0.045, 0.04), ja * 0.92 * step(0.01, jetH));
                float hd = length(vec2(jx, d.y - jetH) / vec2(15.0, 18.0));
                over(oc, oa, vec3(0.04, 0.036, 0.032), smoothstep(1.0, 0.75, hd) * 0.95 * step(0.01, jetH));
            }
        }
        // flying crown droplets
        if (tp < 0.82 && d.y > -80.0 && d.y < 720.0 && abs(d.x) < 1050.0) {
            for (int k = 0; k < 24; k++) {
                float fk = float(k);
                float a = (fk + 0.18 * sin(fk * 7.7)) / 24.0 * PI + 0.12 * sin(fk * 3.3);
                float side = (k % 2 == 0) ? 1.0 : -1.0;
                float sp = 0.55 + 0.65 * hash11(fk * 3.71 + 1.3);
                float vx = cos(a) * (300.0 + 380.0 * sp) * side;
                float vy = (260.0 + 460.0 * sp) * (0.65 + 0.35 * sin(a));
                float bx = 1.62 * 150.0 * cos(a) * side;
                float by = 0.52 * 150.0 * sin(a) + 26.0;
                vec2 pos = vec2(bx + vx * tp, by + vy * tp - 900.0 * tp * tp);
                float rad = (5.0 + 8.0 * hash11(fk * 9.1 + 2.0)) * (1.0 - 0.35 * clamp(tp, 0.0, 1.0));
                vec2 dr = (d - pos) / vec2(rad * (1.0 + 0.25 * tp * 3.0), rad * (1.0 - 0.15 * tp * 2.0));
                if (dot(dr, dr) < 2.0) {
                    float da = smoothstep(1.05, 0.62, length(dr)) * smoothstep(0.0, 0.04, tp) * (1.0 - smoothstep(0.55, 0.82, tp));
                    over(oc, oa, mix(vec3(0.035, 0.032, 0.03), vec3(0.22, 0.17, 0.12), smoothstep(0.4, 1.0, length(dr)) * 0.5), da * 0.95);
                }
            }
        }
    }
    return vec4(oc, clamp(oa, 0.0, 1.0));
}

// ===========================================================================
// ACT II — red-crowned cranes crossing the sky
// ===========================================================================
float chainHelper(vec2 p, vec2 a, vec2 b, vec2 c, vec2 d, float r0, float r1) {
    float x0 = sdCapsule(p, a, b, r0, mix(r0, r1, 0.33));
    float x1 = sdCapsule(p, b, c, mix(r0, r1, 0.33), mix(r0, r1, 0.67));
    float x2 = sdCapsule(p, c, d, mix(r0, r1, 0.67), r1);
    return min(x0, min(x1, x2));
}

vec4 craneOne(vec2 p, vec2 center, float size, float rotA, float f, float alpha) {
    vec2 q = rot(-rotA) * (p - center) / size;
    if (q.x < -2.0 || q.x > 2.05 || q.y < -1.25 || q.y > 1.75) return vec4(0.0);
    float aa = 1.6 / size;
    vec3 C = vec3(0.0); float A = 0.0;
    // ---- far wing ----
    {
        float tip; float dw;
        float tt = clamp((f + 1.0) * 0.5, 0.0, 1.0);
        vec2 sh = vec2(0.24, 0.10);
        vec2 el = sh + vec2(-0.14, 0.30 + 0.34 * f + 0.06);
        vec2 wr = sh + vec2(-0.56, 0.48 + 0.58 * f + 0.12);
        vec2 tp = sh + vec2(-1.08, 0.16 + 0.94 * f + 0.10);
        float dArm = chainHelper(q, sh, el, wr, tp, 0.135, 0.022);
        float dFe = 1e5; float tm = 0.0;
        for (int j = 0; j < 4; j++) {
            float fj = float(j);
            vec2 a = mix(wr, tp, 0.28 + 0.20 * fj);
            vec2 b = a + vec2(-0.42 - 0.14 * fj, -0.09 - 0.05 * fj + 0.08 * f);
            float df = sdCapsule(q, a, b, 0.064 - 0.005 * fj, 0.009);
            dFe = min(dFe, df);
            tm = max(tm, smoothstep(0.55, 1.0, (a.x - q.x) / max(a.x - b.x, 0.05)));
        }
        float d = min(dArm, dFe);
        float fill = smoothstep(aa, -aa, d);
        vec3 wc = mix(vec3(0.93, 0.915, 0.87), vec3(0.60, 0.59, 0.565), smoothstep(0.0, 0.9, tt));
        wc = mix(wc, vec3(0.065, 0.06, 0.055), tm * smoothstep(0.25, 0.9, tm));
        over(C, A, wc, fill * alpha * 0.92);
    }
    // ---- trailing legs ----
    {
        float dL = min(sdCapsule(q, vec2(-0.35, -0.04), vec2(-1.28, -0.16), 0.018, 0.012),
                       sdCapsule(q, vec2(-0.30, -0.07), vec2(-1.15, -0.24), 0.016, 0.011));
        over(C, A, vec3(0.075, 0.068, 0.06), smoothstep(aa, -aa, dL) * alpha * 0.9);
        float dLf = min(sdCapsule(q, vec2(-1.28, -0.16), vec2(-1.52, -0.15), 0.011, 0.006),
                        sdCapsule(q, vec2(-1.15, -0.24), vec2(-1.38, -0.26), 0.010, 0.006));
        over(C, A, vec3(0.08, 0.07, 0.06), smoothstep(aa, -aa, dLf) * alpha * 0.85);
    }
    // ---- body ----
    {
        float dB = sdEllipse(q - vec2(0.0, 0.0), vec2(0.56, 0.145));
        dB = smin(dB, sdEllipse(q - vec2(-0.36, 0.015), vec2(0.26, 0.11)), 0.08);
        float fill = smoothstep(aa, -aa, dB);
        vec3 bc = mix(vec3(0.86, 0.84, 0.79), vec3(0.985, 0.97, 0.93), smoothstep(-0.14, 0.08, q.y));
        // tail plume
        float dTail = sdCapsule(q, vec2(-0.48, 0.02), vec2(-0.86, 0.07), 0.085, 0.02);
        over(C, A, vec3(0.08, 0.073, 0.066), smoothstep(aa, -aa, dTail) * alpha * 0.88);
        over(C, A, bc, fill * alpha);
    }
    // ---- neck, head, beak, crown ----
    {
        float dNeck = chainHelper(q, vec2(0.36, 0.04), vec2(0.62, 0.10), vec2(0.95, 0.18), vec2(1.22, 0.215), 0.105, 0.042);
        float fillN = smoothstep(aa, -aa, dNeck);
        vec3 nc = mix(vec3(0.90, 0.885, 0.845), vec3(0.985, 0.97, 0.93), smoothstep(-0.02, 0.10, q.y - 0.10 * (q.x - 0.4)));
        over(C, A, nc, fillN * alpha);
        // black throat stripe
        float dThroat = sdCapsule(q, vec2(0.52, 0.075), vec2(1.20, 0.175), 0.026, 0.018);
        over(C, A, vec3(0.055, 0.052, 0.05), smoothstep(aa, -aa, dThroat) * alpha * 0.9);
        float dHead = sdEllipse(rot(-0.10) * (q - vec2(1.30, 0.235)), vec2(0.10, 0.064));
        over(C, A, vec3(0.985, 0.972, 0.94), smoothstep(aa, -aa, dHead) * alpha);
        float dCrown = sdEllipse(q - vec2(1.315, 0.292), vec2(0.050, 0.028));
        over(C, A, vec3(0.80, 0.19, 0.105), smoothstep(aa, -aa, dCrown) * alpha);
        float dBeak = sdCapsule(q, vec2(1.385, 0.225), vec2(1.63, 0.175), 0.030, 0.005);
        over(C, A, mix(vec3(0.72, 0.60, 0.34), vec3(0.22, 0.18, 0.12), smoothstep(1.42, 1.63, q.x)), smoothstep(aa, -aa, dBeak) * alpha);
        float dEye = length(q - vec2(1.335, 0.25)) - 0.013;
        over(C, A, vec3(0.03, 0.028, 0.026), smoothstep(aa, -aa, dEye) * alpha);
    }
    // ---- near wing ----
    {
        float tt = clamp((f + 1.0) * 0.5, 0.0, 1.0);
        vec2 sh = vec2(0.10, 0.065);
        vec2 el = sh + vec2(-0.15, 0.31 + 0.35 * f);
        vec2 wr = sh + vec2(-0.62, 0.50 + 0.60 * f);
        vec2 tp = sh + vec2(-1.17, 0.17 + 0.97 * f);
        float dArm = chainHelper(q, sh, el, wr, tp, 0.155, 0.024);
        float dFe = 1e5; float tm = 0.0;
        for (int j = 0; j < 5; j++) {
            float fj = float(j);
            vec2 a = mix(wr, tp, 0.24 + 0.17 * fj);
            vec2 b = a + vec2(-0.46 - 0.15 * fj, -0.10 - 0.055 * fj + 0.10 * f);
            float df = sdCapsule(q, a, b, 0.070 - 0.006 * fj, 0.009);
            dFe = min(dFe, df);
            tm = max(tm, smoothstep(0.48, 0.95, (a.x - q.x) / max(a.x - b.x, 0.05)));
        }
        float d = min(dArm, dFe);
        float fill = smoothstep(aa, -aa, d);
        // soft shading from below for volume
        float shade = smoothstep(-0.10, 0.16, q.y - 0.15 * (sh.x - q.x) + 0.10 * f);
        vec3 wc = mix(vec3(0.80, 0.78, 0.735), vec3(0.992, 0.98, 0.948), shade);
        // feather line separations
        float fl = vnoise(vec2((q.x + 0.3 * q.y) * 9.0, (q.y - 0.3 * q.x) * 3.2));
        wc *= 0.93 + 0.08 * fl;
        wc = mix(wc, vec3(0.06, 0.055, 0.05), tm * 0.94);
        over(C, A, wc, fill * alpha);
    }
    return vec4(C, A) * 1.0;
}

vec4 cranesFx(vec2 p, float t) {
    vec3 C = vec3(0.0); float A = 0.0;
    float appear = smoothstep(3.05, 3.45, t) * (1.0 - smoothstep(4.95, 5.22, t));
    if (appear <= 0.002) return vec4(0.0);
    for (int i = 0; i < 4; i++) {
        float fi = float(i);
        float dt = t - 3.15;
        float bx = 1420.0 + 150.0 * fi + dt * (525.0 + 20.0 * fi) + 34.0 * sin(dt * 0.9 + fi * 1.7);
        float by = 1480.0 + 80.0 * sin(fi * 1.9 + 0.6) + dt * 105.0 + 30.0 * sin(dt * 1.05 + fi * 1.3) - 0.050 * (bx - 1400.0) * (1.0 + 0.12 * sin(fi * 2.2));
        float S = 84.0 + 8.0 * sin(fi * 1.31 + 0.4);
        float flapFreq = 3.1 + 0.25 * fi;
        float glide = 0.62 + 0.38 * smoothstep(-0.2, 0.5, sin(dt * 1.15 + fi * 1.7));
        float f = (0.28 + 0.62 * sin(dt * flapFreq + fi * 1.9)) * glide + 0.10;
        float rotA = -0.07 + 0.05 * sin(dt * 0.8 + fi);
        vec4 c = craneOne(p, vec2(bx, by), S, rotA, f, appear * (0.88 + 0.12 * (fi / 3.0)));
        over(C, A, c.rgb / max(c.a, 1e-4), c.a);
    }
    return vec4(C, clamp(A, 0.0, 1.0));
}

// ===========================================================================
// ACT III / IV / V — impact shockwaves, light bursts and speed flashes
// ===========================================================================
vec4 shockwavesFx(vec2 p, float t, float layer) {
    vec3 C = vec3(0.0); float A = 0.0;
    if (layer < 0.5) {
        // Act III : ink shockwave as the dragon erupts from the valley
        float tp = t - 4.99;
        if (tp > 0.0 && tp < 0.95) {
            vec2 d = p - vec2(1920.0, 960.0);
            float r = length(d * vec2(1.0, 1.12));
            float R = 110.0 + 1550.0 * pow(tp, 0.72);
            float w = 16.0 + 46.0 * exp(-tp * 5.0);
            float ang = atan(d.y, d.x);
            float n = 0.55 + 0.45 * sin(ang * 13.0 + 1.3 * sin(ang * 4.0 + tp * 4.0));
            float ring = smoothstep(w, 0.0, abs(r - R));
            float al = ring * n * exp(-tp * 2.8) * smoothstep(0.0, 0.05, tp) * 0.7;
            C += vec3(0.055, 0.046, 0.038) * al;
            A = max(A, al * 0.9);
            for (int k = 1; k <= 2; k++) {
                float R2 = R * (1.0 - 0.16 * float(k));
                float r2 = smoothstep(8.0, 0.0, abs(r - R2)) * n * exp(-tp * (3.1 + 0.5 * float(k))) * 0.32;
                C += vec3(0.08, 0.065, 0.05) * r2;
            }
        }
    } else {
        // Act IV : roar pulses emanating from the open maw, drawn in front of the dragon
        for (int i = 0; i < 3; i++) {
            float fi = float(i);
            float t0 = 10.53 + fi * 0.42;
            float tp = t - t0;
            if (tp > 0.0 && tp < 0.98) {
                vec2 c0 = vec2(1920.0, 610.0 + fi * 20.0);
                vec2 d = p - c0;
                float r = length(d);
                float R = 210.0 + 2250.0 * pow(tp, 0.76);
                float w = 12.0 + 62.0 * exp(-tp * 4.6);
                float ang = atan(d.y, d.x);
                float nn = fbm3(vec2(ang * 4.0 + fi * 2.0, r * 0.0030 - tp * 1.5));
                float broken = smoothstep(0.26, 0.62, nn + 0.25 * sin(ang * 9.0 + fi * 1.7));
                float ring = smoothstep(w, 0.0, abs(r - R));
                float fade = exp(-tp * 2.5) * smoothstep(0.0, 0.025, tp);
                float a = ring * (0.35 + 0.65 * broken) * fade;
                C += vec3(1.0, 0.88, 0.66) * a * 0.95;
                C += vec3(1.0, 0.72, 0.34) * smoothstep(w * 3.0, 0.0, abs(r - R)) * fade * 0.30;
                float R2 = R * 0.85;
                C += vec3(1.0, 0.92, 0.76) * smoothstep(8.0, 0.0, abs(r - R2)) * fade * 0.42 * (0.4 + 0.6 * broken);
                if (i == 0 && tp < 0.55) {
                    float st = pow(abs(sin(ang * 16.0 + 2.0 * nn + tp * 3.0)), 26.0);
                    float sl = st * smoothstep(350.0, 900.0, r) * (1.0 - smoothstep(900.0, 2300.0, r)) * exp(-tp * 5.5);
                    C += vec3(1.0, 0.82, 0.6) * sl * 0.38;
                }
            }
        }
        // Act V flash at entrance and exit of the body-run, plus the golden eruption flash of Act III
        float fa = (t - 12.03) / 0.065;
        float fb = (t - 14.0) / 0.075;
        float fl = exp(-fa * fa) + 0.75 * exp(-fb * fb);
        C += vec3(1.0, 0.93, 0.80) * fl * 0.46;
        float fc = (t - 5.08) / 0.11;
        C += vec3(1.0, 0.84, 0.58) * exp(-fc * fc) * 0.17;
    }
    return vec4(C, clamp(A, 0.0, 1.0));
}

// foreground mist / clouds / speed streaks that pass in front of the dragon
vec4 foregroundFx(vec2 p, float t) {
    vec3 C = vec3(0.0); float A = 0.0;
    vec2 uv = p / 2160.0;
    // Act III : cloud sea drifting in front of the dragon's tail and the valley
    if (t > 5.0 && t < 8.30) {
        float k = smoothstep(5.0, 5.8, t) * (1.0 - smoothstep(7.82, 8.25, t));
        float low = exp(-pow((p.y / 2160.0 - 0.07) / 0.20, 2.0));
        float n = fbm4(uv * vec2(2.4, 3.4) + vec2(t * 0.12, -t * 0.06) + 3.0);
        float n2 = fbm4(uv * vec2(5.0, 6.5) + vec2(-t * 0.20, t * 0.11) + 9.0);
        float cl = smoothstep(0.42, 0.72, n * 0.68 + n2 * 0.42) * low * k;
        over(C, A, vec3(0.966, 0.949, 0.906), clamp(cl * 1.25, 0.0, 0.80));
    }
    // Act IV : parting clouds around the hero head, then radial rush lines before the body-run
    if (t > 8.70 && t < 12.06) {
        float k = smoothstep(8.70, 9.40, t) * (1.0 - smoothstep(11.90, 12.06, t));
        vec2 rel = (p - vec2(1920.0, 1110.0)) / vec2(1520.0, 860.0);
        float rr = length(rel);
        float n = fbm4(uv * vec2(2.2, 3.2) + vec2(t * 0.10, -t * 0.05) + 4.0);
        vec2 w = vec2(fbm3(uv * 1.8 + vec2(t * 0.06, 0.0)), fbm3(uv * 1.8 + vec2(5.0, t * 0.08)));
        float n2 = fbm4(uv * 3.0 + w * 1.5 + vec2(-t * 0.14, t * 0.08));
        float ringMask = smoothstep(0.86, 1.20, rr) * (0.35 + 0.65 * smoothstep(0.34, 0.72, n * 0.65 + n2 * 0.45));
        float low = exp(-pow((p.y / 2160.0 - 0.0) / 0.082, 2.0)) * smoothstep(0.38, 0.92, abs(rel.x));
        float cl = clamp((ringMask * 0.46 + low * 0.78) * smoothstep(0.34, 0.70, n * 0.60 + n2 * 0.50) * k, 0.0, 0.74);
        over(C, A, vec3(0.965, 0.948, 0.905), cl);
        float sp = smoothstep(11.68, 11.90, t) * (1.0 - smoothstep(11.99, 12.06, t));
        if (sp > 0.001) {
            float a2 = atan(p.y - 1100.0, p.x - 1920.0);
            float r2 = length((p - vec2(1920.0, 1100.0)) * vec2(0.92, 1.0));
            float lines = pow(abs(sin(a2 * 21.0 + 2.0 * sin(a2 * 5.0 + t * 4.0))), 18.0);
            float m = smoothstep(0.10, 0.50, r2 / 1100.0) * (1.0 - smoothstep(1.20, 1.70, r2 / 1100.0));
            C += vec3(1.0, 0.94, 0.82) * lines * m * sp * 0.44;
        }
    }
    // Act V : fast pale mist streaks sweeping past the camera
    if (t > 11.96 && t < 14.08) {
        float k = smoothstep(11.96, 12.14, t) * (1.0 - smoothstep(13.84, 14.08, t));
        float n = fbm4(vec2(uv.x * 1.4 - t * 0.52, uv.y * 4.0 + 1.0));
        float n2 = fbm4(vec2(uv.x * 3.2 - t * 1.05, uv.y * 8.0 + 4.0));
        float st = smoothstep(0.55, 0.82, n * 0.65 + n2 * 0.40) * smoothstep(0.12, 0.55, abs(uv.x - 0.5) * 1.8);
        over(C, A, vec3(0.975, 0.962, 0.93), st * k * 0.52);
    }
    // Act VI : warm cloud veil around the enso as the dragon turns to ink
    if (t > 14.85 && t < 17.06) {
        float k = smoothstep(14.85, 15.35, t) * (1.0 - smoothstep(16.72, 17.06, t));
        vec2 rel = p - vec2(1950.0, 1035.0);
        float rr = length(rel) / 690.0;
        float n = fbm4(uv * vec2(2.3, 3.4) + vec2(t * 0.10, -t * 0.07) + 7.0);
        float n2 = fbm4(uv * vec2(4.6, 6.8) + vec2(-t * 0.16, t * 0.10) + 2.0);
        float halo = exp(-pow((rr - 1.02) / 0.40, 2.0));
        float cl = halo * (0.30 + 0.42 * (n * 0.62 + n2 * 0.42)) * k;
        over(C, A, vec3(0.952, 0.930, 0.885), clamp(cl, 0.0, 0.60));
    }
    return vec4(C, clamp(A, 0.0, 1.0));
}

void main() {
    vec2 p = gl_FragCoord.xy / uRes * vec2(3840.0, 2160.0);
    float t = uT;
    vec4 res = vec4(0.0);
    if (uLayer < 0.5) {
        if (t < 3.05) {
            res = act1Fx(p, t);
        } else if (t < 5.35) {
            res = cranesFx(p, t);
        }
        vec4 sw = shockwavesFx(p, t, 0.0);
        res.rgb += sw.rgb;
        res.a = max(res.a, sw.a);
    } else {
        res = foregroundFx(p, t);
        vec4 sw = shockwavesFx(p, t, 1.0);
        res.rgb += sw.rgb;
        res.a = max(res.a, sw.a);
    }
    fragColor = res;
}
