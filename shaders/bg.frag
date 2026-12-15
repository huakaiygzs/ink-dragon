uniform vec2 uRes;
uniform float uT;
uniform sampler2DArray uDye;
uniform sampler2D uPine;
uniform float uDyeOn;
uniform float uDyeLayers;
out vec4 fragColor;

// ---------------------------------------------------------------------------
// xuan paper
// ---------------------------------------------------------------------------
vec3 paperBase(vec2 p, float t) {
    vec2 q = p / 2160.0;
    float mott = fbm4(q * 1.9 + vec2(3.1, 7.7));
    float fine = fbm3(q * 7.5 + vec2(1.3, 4.4));
    float tone = 0.5 + 0.5 * (mott * 0.7 + fine * 0.3);
    vec3 base = mix(vec3(0.918, 0.890, 0.832), vec3(0.968, 0.948, 0.895), tone);
    base += (fbm3(q * 2.6 + 11.0) - 0.5) * vec3(0.030, 0.024, 0.015);
    // long paper fibres
    float fa = vnoise(vec2(p.x * 0.018, p.y * 0.62) + 3.7);
    float fb = vnoise(vec2(p.x * 0.75, p.y * 0.020) + 8.1);
    float fibre = smoothstep(0.66, 0.88, fa * fb * 1.9);
    base -= vec3(0.034, 0.029, 0.021) * fibre;
    // faint tea stain blooms
    float bloom = smoothstep(0.55, 0.85, fbm3(q * 1.3 + 17.0));
    base = mix(base, base * vec3(0.966, 0.956, 0.938), bloom * 0.45);
    return base;
}

// ---------------------------------------------------------------------------
// mountains
// ---------------------------------------------------------------------------
float gPeaks(float tt, float seed) {
    float s = 0.0;
    for (int i = 0; i < 5; i++) {
        float fi = float(i);
        float cx = fi * 2.30 - 2.2 + (hash11(seed * 3.7 + fi * 1.3) - 0.5) * 1.05;
        float wid = 0.56 + 0.52 * hash11(seed * 9.1 + fi * 7.7);
        float hgt = 0.44 + 0.56 * hash11(seed * 5.3 + fi * 2.9);
        float d = abs(tt - cx) / wid;
        float pk = hgt * exp(-pow(d, 1.55) * 1.85);
        s = max(s, pk);
    }
    return s;
}

float ridgeY(float x, float seed, float baseY, float amp, float freq, float valleyK) {
    float pk = gPeaks(x * freq + seed * 1.31, seed);
    float det = fbm3(vec2(x * 0.011 + seed * 7.1, seed * 2.3 + x * 0.0016)) - 0.5;
    float fine = ridgeNoise(vec2(x * 0.0040 + seed * 3.0, seed * 1.7)) - 0.42;
    float vk = 1.0 - valleyK * (1.0 - smoothstep(0.04, 0.40, abs(x - 1920.0) / 1920.0));
    return baseY + amp * vk * (pk - 0.42) + amp * 0.15 * det + amp * 0.18 * fine * (0.5 + 0.5 * vk);
}

float pineAnchor(int i, int k) {
    if (i == 3) return (k == 0) ? 760.0 : (k == 1) ? 2960.0 : 1e6;
    if (i == 4) return (k == 0) ? 430.0 : (k == 1) ? 1640.0 : (k == 2) ? 3260.0 : 1e6;
    if (i == 5) return (k == 0) ? 250.0 : (k == 1) ? 690.0 : (k == 2) ? 3160.0 : (k == 3) ? 3620.0 : 1e6;
    return 1e6;
}

vec3 drawSun(vec3 col, vec2 p, vec2 c, float r, float amt, float t) {
    vec2 d = p - c;
    float dist = length(d);
    if (amt < 0.004) return col;
    float glow = exp(-dist / (r * 2.3));
    col = mix(col, col * vec3(1.02, 0.92, 0.80) + vec3(0.11, 0.050, 0.016) * glow, clamp(glow * 0.78 * amt, 0.0, 1.0));
    float n = fbm3(d * 0.014 + vec2(2.2, t * 0.04));
    float body = smoothstep(r + 3.5, r - 3.5, dist + (n - 0.5) * 9.0);
    float pig = 0.72 + 0.28 * fbm3(d * 0.011 + 5.3);
    pig *= 0.90 + 0.10 * vnoise(d * 0.09);
    vec3 sunCol = mix(vec3(0.72, 0.155, 0.095), vec3(0.875, 0.25, 0.145), pig);
    sunCol = mix(sunCol, vec3(0.92, 0.35, 0.20), smoothstep(r * 0.7, r, dist) * 0.20);
    col = mix(col, sunCol, body * amt);
    return col;
}

vec3 landscape(vec2 p, float t, float zoom, float focusY, float panX, float panY,
               float reveal, float alphaMul, float nearFade, float sunAmt, float sunY, float pineAmt) {
    const float LB[6] = float[6](1510.0, 1445.0, 1340.0, 1205.0, 1020.0, 755.0);
    const float LA[6] = float[6](270.0, 375.0, 455.0, 500.0, 575.0, 680.0);
    const float LF[6] = float[6](0.00082, 0.00090, 0.00097, 0.00102, 0.00105, 0.00099);
    const float LAl[6] = float[6](0.155, 0.225, 0.33, 0.46, 0.62, 0.80);
    const float LFa[6] = float[6](260.0, 310.0, 360.0, 430.0, 520.0, 620.0);
    const float LVk[6] = float[6](0.0, 0.08, 0.15, 0.28, 0.45, 0.62);
    vec3 col = paperBase(p, t);
    vec2 focus = vec2(1920.0, focusY);
    float rc = reveal * 1.27;

    for (int i = 0; i < 6; i++) {
        float fi = float(i);
        if (i == 2 && sunAmt > 0.004) {
            float zs = 1.0 + (zoom - 1.0) * 0.48;
            vec2 ps = focus + (p - vec2(panX, panY) * 0.45 - focus) / zs;
            col = drawSun(col, ps, vec2(2930.0, sunY), 148.0, sunAmt, t);
        }
        float zl = 1.0 + (zoom - 1.0) * (0.56 + 0.08 * fi);
        vec2 panL = vec2(panX, panY) * (0.30 + 0.085 * fi);
        vec2 q = focus + (p - panL - focus) / zl;
        float seed = 3.0 + fi * 2.63;
        float ry = ridgeY(q.x, seed, LB[i], LA[i], LF[i], LVk[i]);
        float d = ry - q.y;
        float vis = 1.0;
        if (i >= 3) {
            float nv4 = (i == 3) ? 0.42 : (i == 4) ? 0.28 : 0.10;
            vis = mix(1.0, nv4, nearFade);
        }
        float rth = fi * 0.105 + 0.10 * fbm2(vec2(q.x * 0.0038 + fi * 7.0, q.y * 0.0029));
        float rm = smoothstep(rth, rth + 0.17, rc);
        float dens = LAl[i] * alphaMul * rm * vis;

        if (dens > 0.002 && d > -5.0) {
            float cun = fbm3(vec2(q.x * 0.024 + seed * 4.0, q.y * 0.0040 + seed));
            float cun2 = fbm3(vec2(q.x * 0.062 + seed * 1.7, q.y * 0.0085));
            float brush = 0.58 + 0.50 * cun + 0.26 * (cun2 - 0.5);
            float body = exp(-max(d, 0.0) / LFa[i]);
            float aa = smoothstep(-2.2, 2.2, d);
            float wash = aa * (0.16 + 0.84 * body) * brush;
            // concentrated wet ink along the crest, broken by cun strokes
            float accent = smoothstep(38.0, 0.0, d) * (0.42 + 0.58 * cun2) * 0.52;
            // soft cliff folds in the wash (vertical cun)
            float fold = smoothstep(0.56, 0.84, vnoise(vec2(q.x * 0.075 + seed, q.y * 0.0036 + seed * 2.0))) * 0.26 * body;
            float inkA = dens * (wash * 0.92 + accent + fold);
            // drifting cloud / mist cutouts
            float mn = fbm3(vec2(q.x * 0.0020 + t * 0.020 + seed * 3.0, q.y * 0.0031 - t * 0.012 + seed));
            float cut = smoothstep(0.45, 0.70, mn + 0.25 * (d / LFa[i]));
            cut *= smoothstep(0.03, 0.70, d / LFa[i]);
            inkA *= 1.0 - 0.76 * cut;
            // feathery wet edge
            inkA *= 0.86 + 0.14 * vnoise(q * vec2(0.040, 0.040) + seed);
            inkA = clamp(inkA, 0.0, 0.96);
            vec3 inkC = mix(vec3(0.050, 0.046, 0.042), vec3(0.21, 0.175, 0.14), clamp(0.38 * cun * body + 0.10 * cun2, 0.0, 1.0));
            col = mix(col, inkC, inkA);
        }

        // pines perched on ridge shoulders (evaluated outside the wash test)
        if (i >= 3 && pineAmt > 0.01 && rm > 0.08 && dens > 0.002) {
            for (int k = 0; k < 4; k++) {
                float wx = pineAnchor(i, k);
                if (wx > 1e5) continue;
                float hgt = (i == 3 ? 150.0 : (i == 4 ? 215.0 : 285.0)) * (0.82 + 0.36 * hash11(wx * 0.137 + seed));
                float py = ridgeY(wx, seed, LB[i], LA[i], LF[i], LVk[i]) - hgt * 0.03;
                if (abs(q.x - wx) < hgt * 0.31 && q.y > py - hgt * 0.05 && q.y < py + hgt * 1.04) {
                    vec2 puv = vec2((q.x - wx) / (hgt * 0.62) + 0.5, (q.y - py) / hgt);
                    if (puv.x > 0.0 && puv.x < 1.0 && puv.y > 0.0 && puv.y < 1.0) {
                        float pa = texture(uPine, puv).a;
                        // only where the ridge wash exists (not floating in sky)
                        float below = smoothstep(-hgt * 0.03, 14.0, d);
                        float pa2 = clamp(pa * 1.25, 0.0, 1.0) * pineAmt * (0.45 + 0.55 * below);
                        col = mix(col, vec3(0.038, 0.034, 0.031), clamp(pa2 * (0.72 + 0.28 * LAl[i]) * alphaMul * rm * (i == 4 ? mix(1.0, 0.5, nearFade) : 1.0), 0.0, 0.92));
                    }
                }
            }
        }
    }

    // drifting cloud sea woven between the ridges
    float cloudAmt = smoothstep(2.8, 4.05, t) * (1.0 - 0.28 * smoothstep(6.5, 7.8, t));
    cloudAmt *= 1.0 - smoothstep(16.3, 17.4, t) * 0.86;
    if (cloudAmt > 0.01) {
        float n = fbm4(vec2(p.x * 0.0017 + t * 0.022, p.y * 0.0036 - t * 0.010 + 4.0));
        float n2 = fbm3(vec2(p.x * 0.0048 - t * 0.030 + 2.0, p.y * 0.0075 + 5.0));
        float b1 = (p.y - (545.0 + 170.0 * (n - 0.5))) / 235.0;
        float b2 = (p.y - (880.0 + 280.0 * (n2 - 0.5))) / 135.0;
        float b3 = (p.y - (1160.0 + 180.0 * (n - 0.5))) / 90.0;
        float band1 = exp(-b1 * b1);
        float band2 = exp(-b2 * b2) * 0.58;
        float band3 = exp(-b3 * b3) * 0.25;
        float wisp = smoothstep(0.28, 0.74, n * 0.68 + n2 * 0.42);
        float ca = clamp((band1 + band2 + band3) * wisp * cloudAmt * 0.94, 0.0, 0.94);
        col = mix(col, vec3(0.962, 0.944, 0.900), ca);
    }
    return col;
}

// ---------------------------------------------------------------------------
// Act I : ink fluid bloom on paper
// ---------------------------------------------------------------------------
float dyeAt(vec2 uv, float lf) {
    float l0 = floor(lf);
    float l1 = min(l0 + 1.0, uDyeLayers - 1.0);
    float fr = fract(lf);
    return mix(texture(uDye, vec3(uv, l0)).r, texture(uDye, vec3(uv, l1)).r, fr);
}

vec3 act1Scene(vec2 p, float t) {
    vec3 col = paperBase(p, t);
    float z = 1.0 + 0.115 * smoothstep(0.0, 2.65, t);
    vec2 c = vec2(1920.0, 1180.0);
    vec2 q = c + (p - c) / z;
    if (t > 1.40) {
        vec2 dq = q - c;
        float grow = smoothstep(1.41, 2.46, t);
        float Rg = 88.0 + 940.0 * pow(grow, 0.84);
        float timeS = t - 1.42;
        vec2 u = dq / Rg;
        u.x *= 0.80;
        u.y *= 0.94;
        float r = length(u);
        float ang = atan(u.y, u.x);
        // swirling coordinate frame: inner ink turns faster than the rim
        vec2 w1 = vec2(fbm3(u * 1.45 + vec2(timeS * 0.28, 1.0)), fbm3(u * 1.45 + vec2(5.2, -timeS * 0.22 + 2.0)));
        float swAng = ang + 0.34 * timeS / (0.55 + r) + 0.55 * (w1.x - 0.5);
        // logarithmic spiral arms give the bloom its curling, cloud-like structure
        float armPhase = swAng * 3.0 - log(r + 0.16) * 4.2 + 1.15 * timeS + 3.4 * (w1.y - 0.5)
                       + 2.0 * (fbm3(u * 2.4 + vec2(3.3, timeS * 0.25)) - 0.5);
        float arms = 0.5 + 0.5 * cos(armPhase);
        vec2 sc = vec2(cos(swAng), sin(swAng)) * r;
        float n = fbm4(sc * 2.45 + w1 * 1.35 + vec2(timeS * 0.12, 0.0));
        float n2 = fbm3(sc * 5.2 - w1 * 1.6 + vec2(1.3, 4.1));
        float edgeR = 0.84 + 0.32 * arms + 0.56 * (n - 0.5) + 0.22 * (n2 - 0.5);
        edgeR = max(edgeR, 0.28);
        float env = smoothstep(edgeR * 1.03, edgeR * 0.20, r);
        float billow = smoothstep(0.40, 0.76, n * 0.68 + arms * 0.42);
        float dens = env * (billow * 0.86 + 0.26 * smoothstep(0.30, 0.80, arms) * env);
        // curled thin filaments and ink threads
        float fil = fbm4(vec2(swAng * (2.6 / PI) + 1.1 * n, log(r + 0.12) * 5.4 - timeS * 0.9) + w1 * 1.5);
        dens += env * smoothstep(0.58, 0.84, fil * 0.64 + arms * 0.46) * 0.56;
        // dense bloom heart
        dens += exp(-r * r * 11.0) * (0.34 + 0.66 * arms) * (0.50 + 0.50 * smoothstep(1.35, 1.85, t));
        // stable-fluid dye adds the ink-rich inner body and fine mixing detail
        float simMix = smoothstep(1.52, 1.92, t) * smoothstep(0.0, 0.10, grow);
        float raw = 0.0;
        if (uDyeOn > 0.5) {
            vec2 uv = dq / 1900.0 + 0.5;
            vec2 wuv = uv + (w1 - 0.5) * 0.055 * smoothstep(0.0, 0.55, grow);
            raw = dyeAt(wuv, clamp((t - 1.52) * 20.0, 0.0, uDyeLayers - 1.001));
        }
        float sim = 1.0 - exp(-1.35 * raw);
        dens = dens * (1.0 - 0.28 * simMix) + sim * 0.46 * simMix * smoothstep(0.02, 0.3, env + 0.35);
        dens *= smoothstep(1.415, 1.50, t);
        float th = fbm4(q * vec2(0.0070, 0.0100) + vec2(t * 0.16, -t * 0.11));
        float th2 = fbm3(q * vec2(0.026, 0.031) + vec2(-t * 0.32, t * 0.22));
        dens *= 0.82 + 0.36 * (th - 0.5) + 0.10 * (th2 - 0.5);
        float fade = 1.0 - smoothstep(2.44, 2.96, t);
        float halo = smoothstep(0.0, 0.52, dens) * 0.26 * fade;
        float bodyA = smoothstep(0.060, 0.64, dens) * 0.95 * fade;
        float core = smoothstep(0.58, 1.05, dens) * 0.62 * fade;
        col = mix(col, vec3(0.46, 0.37, 0.285), halo * 0.86);
        col = mix(col, warmInk(0.18 + 0.40 * th + 0.18 * th2), bodyA * 0.90);
        col = mix(col, vec3(0.026, 0.024, 0.023) + 0.026 * th2, core);
        // fine ink droplets thrown out around the cloud
        float rd = length(dq / vec2(1.30, 1.0));
        float an = atan(dq.y, dq.x);
        float dustBand = smoothstep(230.0, 430.0, rd) * (1.0 - smoothstep(390.0, 790.0, rd));
        float dust = smoothstep(0.815, 0.94, vnoise(vec2(an * 34.0, rd * 0.021 - t * 0.6)));
        float fadeD = (1.0 - smoothstep(2.44, 2.96, t)) * smoothstep(1.55, 1.95, t);
        col = mix(col, vec3(0.10, 0.085, 0.07), dust * dustBand * fadeD * 0.42);
    }
    return col;
}

// ---------------------------------------------------------------------------
// Act IV : cloud passage and parting sky
// ---------------------------------------------------------------------------
vec3 cloudScene(vec2 p, float t) {
    vec2 q = p / 2160.0;
    vec3 base = vec3(0.922, 0.902, 0.858);
    vec2 w = vec2(fbm3(q * 2.1 + vec2(t * 0.10, 0.0)), fbm3(q * 2.1 + vec2(5.2, t * 0.13)));
    float c1 = fbm4(q * 3.1 + w * 1.8 + vec2(-t * 0.16, t * 0.05));
    float c2 = fbm3(q * 5.8 - w * 1.3 + vec2(t * 0.22, 3.0));
    float dens = smoothstep(0.34, 0.76, c1 * 0.70 + c2 * 0.30);
    vec3 col = mix(base, vec3(0.66, 0.63, 0.59), dens * 0.48);
    float hi = smoothstep(0.56, 0.90, c1 * 0.60 + (1.0 - c2) * 0.50);
    col = mix(col, vec3(0.980, 0.962, 0.925), hi * 0.52);

    float open = smoothstep(8.85, 10.10, t);
    vec2 rel = (p - vec2(1920.0, 1110.0)) / vec2(1200.0, 780.0);
    float rr = length(rel);
    // storm-like flanks and a luminous golden heart behind the charging head
    float flank = smoothstep(0.50, 1.28, rr) * open;
    float fn = fbm3(q * 4.2 + vec2(t * 0.08, 2.0));
    col = mix(col, mix(vec3(0.30, 0.28, 0.255), vec3(0.52, 0.48, 0.43), fn), flank * (0.42 + 0.28 * fn));
    float glow = exp(-rr * rr * 1.55) * open;
    col = mix(col, vec3(0.905, 0.765, 0.560), glow * 0.38);
    float core = exp(-rr * rr * 7.5) * open;
    col = mix(col, vec3(0.995, 0.978, 0.940), core * 0.62);
    // dark ink cloud rolls at the corners during the roar
    float roar = smoothstep(10.35, 10.80, t) * (1.0 - smoothstep(11.9, 12.1, t));
    float rolls = smoothstep(0.55, 0.85, fbm3(q * 3.0 + w * 2.0 + vec2(0.0, -t * 0.15)));
    col = mix(col, vec3(0.16, 0.15, 0.14), smoothstep(0.72, 1.42, rr) * rolls * 0.52 * roar);

    if (open > 0.01) {
        float ry = 690.0 + 150.0 * (gPeaks(p.x * 0.00105 + 4.3, 13.0) - 0.42)
                 + 60.0 * (ridgeNoise(vec2(p.x * 0.004, 9.0)) - 0.42);
        float d = ry - p.y;
        float ma = smoothstep(-3.0, 5.0, d) * exp(-max(d, 0.0) / 270.0) * 0.30 * open;
        float tex = 0.72 + 0.28 * fbm3(vec2(p.x * 0.012, p.y * 0.02));
        col = mix(col, mix(vec3(0.21, 0.19, 0.175), vec3(0.48, 0.44, 0.39), tex * 0.5), ma);
    }

    float wh = smoothstep(7.60, 8.14, t) * (1.0 - 0.58 * smoothstep(8.85, 9.75, t));
    col = mix(col, vec3(0.972, 0.958, 0.925), wh * 0.92);
    return col;
}

// ---------------------------------------------------------------------------
// Act V : rushing cloud tunnel / speed streaks
// ---------------------------------------------------------------------------
vec3 tunnelScene(vec2 p, float t) {
    vec2 d = p - vec2(1920.0, 1100.0);
    d.x *= 0.93;
    float r = length(d) / 1180.0;
    float a = atan(d.y, d.x);
    float lr = log(r + 0.06);
    float s1 = fbm4(vec2(a * 5.5 + 1.2 * sin(lr * 2.2 + t * 2.0), lr * 3.6 - t * 5.4));
    float s2 = fbm3(vec2(a * 19.0, lr * 7.0 - t * 11.0));
    float s3 = fbm3(vec2(a * 42.0 + 2.0, lr * 10.0 - t * 17.0));
    float streak = s1 * 0.50 + s2 * 0.32 + s3 * 0.18;
    vec3 col = mix(vec3(0.935, 0.915, 0.868), vec3(0.64, 0.61, 0.56), smoothstep(0.34, 0.74, streak) * (0.42 + 0.44 * r));
    col = mix(col, vec3(0.978, 0.964, 0.932), smoothstep(0.56, 0.88, s1 * 0.7 + s3 * 0.3) * 0.56);
    col += vec3(0.24, 0.16, 0.05) * smoothstep(0.74, 0.93, s2 * 0.6 + s3 * 0.45) * (0.35 + 0.35 * sin(a * 3.0 + t * 5.0));
    col = mix(col, vec3(0.985, 0.970, 0.940), exp(-r * r * 4.2) * 0.55);
    col = mix(col, vec3(0.22, 0.20, 0.185), smoothstep(0.80, 1.85, r) * 0.60);
    return col;
}

void main() {
    vec2 p = gl_FragCoord.xy / uRes * vec2(3840.0, 2160.0);
    float t = uT;
    vec3 col = paperBase(p, t);

    bool wantLand = (t >= 2.40 && t < 8.30) || (t > 13.78);
    if (wantLand) {
        float zoom = 1.0, focusY = 1130.0, panX = 0.0, panY = 0.0;
        float reveal = 1.0, alphaMul = 1.0, nearFade = 0.0, sunAmt = 0.0, sunY = 1670.0, pineAmt = 1.0;
        if (t < 5.05) {
            float u = smoothstep(2.5, 5.0, t);
            zoom = 1.0 + 0.16 * smoothstep(2.5, 5.1, t);
            focusY = 1125.0 + 45.0 * u;
            panY = 16.0 * u;
            reveal = smoothstep(2.42, 4.10, t);
            sunAmt = smoothstep(3.10, 4.40, t);
            sunY = 1450.0 + 245.0 * smoothstep(3.05, 4.65, t);
            pineAmt = smoothstep(3.15, 4.05, t);
        } else if (t < 8.30) {
            float u1 = smoothstep(5.0, 6.2, t);
            float u2 = smoothstep(6.2, 7.8, t);
            zoom = mix(1.16, 1.03, u1) + 0.045 * u2;
            focusY = 1160.0 + 25.0 * u2;
            panX = 70.0 * sin((t - 5.0) * 0.85) + 140.0 * u2;
            panY = 16.0 * sin((t - 5.0) * 1.25);
            sunAmt = 0.95 * (1.0 - 0.5 * smoothstep(6.4, 7.6, t));
            sunY = 1695.0;
        } else if (t < 14.32) {
            zoom = 1.12 - 0.10 * smoothstep(14.0, 15.6, t);
            focusY = 1080.0;
            reveal = 1.0;
            sunAmt = 0.50 * (1.0 - smoothstep(14.7, 16.3, t));
            sunY = 1540.0;
            pineAmt = 0.8;
        } else {
            float uPull = smoothstep(14.0, 15.6, t);
            float uSeal = smoothstep(16.6, 17.5, t);
            zoom = (1.12 - 0.10 * uPull) + 0.020 * smoothstep(15.6, 17.0, t) + 0.028 * smoothstep(17.0, 20.0, t);
            focusY = 1068.0 - 12.0 * uSeal;
            reveal = 1.0;
            alphaMul = mix(1.0, 0.54, smoothstep(14.6, 17.0, t));
            alphaMul *= 1.0 - 0.16 * smoothstep(17.0, 19.8, t);
            nearFade = smoothstep(14.8, 17.1, t);
            sunAmt = 0.50 * (1.0 - smoothstep(14.7, 16.3, t));
            sunY = 1540.0;
            pineAmt = 1.0 - 0.86 * smoothstep(14.9, 17.1, t);
        }
        col = landscape(p, t, zoom, focusY, panX, panY, reveal, alphaMul, nearFade, sunAmt, sunY, pineAmt);
    }

    if (t < 3.0) {
        vec3 a1 = act1Scene(p, t);
        float k = smoothstep(2.42, 2.98, t);
        col = mix(a1, col, k);
    }

    if (t >= 7.55 && t < 12.25) {
        vec3 cl = cloudScene(p, t);
        float k = smoothstep(7.55, 8.16, t) * (1.0 - smoothstep(11.94, 12.16, t));
        col = mix(col, cl, k);
    }

    if (t >= 11.90 && t < 14.35) {
        vec3 tn = tunnelScene(p, t);
        float k = smoothstep(11.92, 12.16, t) * (1.0 - smoothstep(13.86, 14.26, t));
        col = mix(col, tn, k);
    }

    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
