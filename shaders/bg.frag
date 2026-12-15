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
    vec3 base = mix(vec3(0.895, 0.860, 0.790), vec3(0.958, 0.932, 0.872), tone);
    // warm / cool cloudy variations
    base += (fbm3(q * 2.6 + 11.0) - 0.5) * vec3(0.038, 0.030, 0.018);
    // long paper fibres
    float fa = vnoise(vec2(p.x * 0.018, p.y * 0.62) + 3.7);
    float fb = vnoise(vec2(p.x * 0.75, p.y * 0.020) + 8.1);
    float fibre = smoothstep(0.66, 0.88, fa * fb * 1.9);
    base -= vec3(0.040, 0.034, 0.024) * fibre;
    // faint tea stain blooms
    float bloom = smoothstep(0.55, 0.85, fbm3(q * 1.3 + 17.0));
    base = mix(base, base * vec3(0.955, 0.945, 0.925), bloom * 0.45);
    return base;
}

// ---------------------------------------------------------------------------
// mountains
// ---------------------------------------------------------------------------
float gPeaks(float tt, float seed) {
    float s = 0.0;
    for (int i = 0; i < 5; i++) {
        float fi = float(i);
        float cx = fi * 2.25 - 2.0 + (hash11(seed * 3.7 + fi * 1.3) - 0.5) * 0.95;
        float wid = 0.52 + 0.50 * hash11(seed * 9.1 + fi * 7.7);
        float hgt = 0.48 + 0.52 * hash11(seed * 5.3 + fi * 2.9);
        float d = abs(tt - cx) / wid;
        float pk = hgt * exp(-pow(d, 1.55) * 2.0);
        s = max(s, pk);
    }
    return s;
}

float ridgeY(float x, float seed, float baseY, float amp, float freq) {
    float pk = gPeaks(x * freq + seed * 1.31, seed);
    float det = fbm3(vec2(x * 0.011 + seed * 7.1, seed * 2.3 + x * 0.0016)) - 0.5;
    float fine = ridgeNoise(vec2(x * 0.0042 + seed * 3.0, seed * 1.7)) - 0.42;
    return baseY + amp * (pk - 0.42) + amp * 0.15 * det + amp * 0.17 * fine;
}

float pineAnchor(int i, int k) {
    if (i == 4) return (k == 0) ? 560.0 : (k == 1) ? 1260.0 : (k == 2) ? 3030.0 : 1e6;
    if (i == 5) return (k == 0) ? 390.0 : (k == 1) ? 1470.0 : (k == 2) ? 2480.0 : (k == 3) ? 3320.0 : 1e6;
    if (i == 6) return (k == 0) ? 250.0 : (k == 1) ? 3570.0 : (k == 2) ? 6060.0 : (k == 3) ? 7250.0 : 1e6;
    return 1e6;
}

vec3 drawSun(vec3 col, vec2 p, vec2 c, float r, float amt, float t) {
    vec2 d = p - c;
    float dist = length(d);
    if (amt < 0.004) return col;
    // warm atmospheric halo
    float glow = exp(-dist / (r * 2.1));
    col = mix(col, col * vec3(1.02, 0.93, 0.82) + vec3(0.10, 0.045, 0.015) * glow, clamp(glow * 0.75 * amt, 0.0, 1.0));
    float n = fbm3(d * 0.014 + vec2(2.2, t * 0.04));
    float body = smoothstep(r + 3.5, r - 3.5, dist + (n - 0.5) * 9.0);
    // watercolour pigment texture inside the disc
    float pig = 0.72 + 0.28 * fbm3(d * 0.011 + 5.3);
    pig *= 0.90 + 0.10 * vnoise(d * 0.09);
    vec3 sunCol = mix(vec3(0.72, 0.155, 0.095), vec3(0.86, 0.245, 0.14), pig);
    sunCol = mix(sunCol, vec3(0.90, 0.34, 0.20), smoothstep(r * 0.7, r, dist) * 0.20);
    col = mix(col, sunCol, body * amt);
    return col;
}

vec3 landscape(vec2 p, float t, float zoom, float focusY, float panX, float panY,
               float reveal, float alphaMul, float nearFade, float sunAmt, float sunY, float pineAmt) {
    const float LB[7] = float[7](1565.0, 1512.0, 1442.0, 1342.0, 1212.0, 1012.0, 730.0);
    const float LA[7] = float[7](250.0, 330.0, 425.0, 510.0, 580.0, 650.0, 670.0);
    const float LF[7] = float[7](0.00090, 0.00098, 0.00104, 0.00110, 0.00116, 0.00108, 0.00098);
    const float LAl[7] = float[7](0.14, 0.21, 0.30, 0.42, 0.57, 0.74, 0.88);
    const float LFa[7] = float[7](230.0, 270.0, 320.0, 380.0, 460.0, 540.0, 660.0);
    vec3 col = paperBase(p, t);
    vec2 focus = vec2(1920.0, focusY);
    float rc = reveal * 1.27;

    for (int i = 0; i < 7; i++) {
        float fi = float(i);
        if (i == 2 && sunAmt > 0.004) {
            float zs = 1.0 + (zoom - 1.0) * 0.48;
            vec2 ps = focus + (p - vec2(panX, panY) * 0.45 - focus) / zs;
            col = drawSun(col, ps, vec2(2790.0, sunY), 142.0, sunAmt, t);
        }
        float zl = 1.0 + (zoom - 1.0) * (0.56 + 0.07 * fi);
        vec2 panL = vec2(panX, panY) * (0.32 + 0.085 * fi);
        vec2 q = focus + (p - panL - focus) / zl;
        float seed = 3.0 + fi * 2.63;
        float ry = ridgeY(q.x, seed, LB[i], LA[i], LF[i]);
        float d = ry - q.y;
        // coarse visibility / reveal threshold
        float vis = 1.0 - smoothstep(0.55, 1.0, nearFade) * ((i >= 4) ? 1.0 : 0.0);
        if (i >= 4) vis = mix(1.0, (i == 4 ? 0.55 : i == 5 ? 0.20 : 0.08), nearFade);
        float rth = fi * 0.092 + 0.10 * fbm2(vec2(q.x * 0.0038 + fi * 7.0, q.y * 0.0029));
        float rm = smoothstep(rth, rth + 0.16, rc);
        float dens = LAl[i] * alphaMul * rm * vis;
        if (dens > 0.002 && d > -6.0) {
            // ink wash body fading downward into mist
            float cun = fbm3(vec2(q.x * 0.026 + seed * 4.0, q.y * 0.0040 + seed));
            float cun2 = fbm3(vec2(q.x * 0.070 + seed * 1.7, q.y * 0.0085));
            float brush = 0.55 + 0.55 * cun + 0.24 * (cun2 - 0.5);
            float body = exp(-max(d, 0.0) / LFa[i]);
            float aa = smoothstep(-2.0, 2.0, d);
            float wash = aa * (0.20 + 0.80 * body) * brush;
            // dark ridge accent
            float accent = smoothstep(46.0, 0.0, d) * (0.50 + 0.50 * cun2) * 0.62;
            // vertical cliff folds (cunfa)
            float fold = smoothstep(0.56, 0.84, vnoise(vec2(q.x * 0.085 + seed, q.y * 0.0035 + seed * 2.0))) * 0.30 * body;
            float inkA = dens * (wash * 0.88 + accent + fold);
            // cloud / mist cutting into the layer
            float mn = fbm3(vec2(q.x * 0.0020 + t * 0.020 + seed * 3.0, q.y * 0.0031 - t * 0.012 + seed));
            float cut = smoothstep(0.47, 0.70, mn + 0.24 * (d / LFa[i]));
            cut *= smoothstep(0.03, 0.75, d / LFa[i]);
            inkA *= 1.0 - 0.74 * cut;
            // a little edge fuzz so ridges look like wet brush, not vectors
            inkA *= 0.86 + 0.14 * vnoise(q * vec2(0.045, 0.045) + seed);
            inkA = clamp(inkA, 0.0, 0.96);
            vec3 inkC = mix(vec3(0.050, 0.046, 0.042), vec3(0.20, 0.17, 0.14), clamp(0.32 * cun * body, 0.0, 1.0));
            col = mix(col, inkC, inkA);

            // pines perched on the nearer ridges
            if (i >= 4 && pineAmt > 0.01 && rm > 0.05) {
                for (int k = 0; k < 4; k++) {
                    float wx = pineAnchor(i, k);
                    if (wx > 1e5) continue;
                    float hgt = (i == 4 ? 165.0 : (i == 5 ? 235.0 : 300.0)) * (0.82 + 0.36 * hash11(wx * 0.137 + seed));
                    float py = ridgeY(wx, seed, LB[i], LA[i], LF[i]) - 7.0;
                    if (abs(q.x - wx) < hgt * 0.32 && q.y > py - 12.0 && q.y < py + hgt * 1.04) {
                        vec2 puv = vec2((q.x - wx) / (hgt * 0.62) + 0.5, (q.y - py + 3.0) / hgt);
                        if (puv.x > 0.0 && puv.x < 1.0 && puv.y > 0.0 && puv.y < 1.0) {
                            float pa = texture(uPine, puv).a;
                            float cutMist = 1.0 - 0.6 * cut;
                            col = mix(col, vec3(0.036, 0.033, 0.030), clamp(pa * dens * 1.45 * pineAmt * cutMist, 0.0, 0.95));
                        }
                    }
                }
            }
        }
    }

    // drifting cloud sea between the ridges
    float cloudAmt = smoothstep(2.7, 4.0, t) * (1.0 - 0.30 * smoothstep(6.5, 7.8, t));
    cloudAmt *= 1.0 - smoothstep(16.4, 17.4, t) * 0.85;
    if (cloudAmt > 0.01) {
        float n = fbm4(vec2(p.x * 0.0017 + t * 0.022, p.y * 0.0036 - t * 0.010 + 4.0));
        float n2 = fbm3(vec2(p.x * 0.0048 - t * 0.030 + 2.0, p.y * 0.0075 + 5.0));
        float b1 = (p.y - (735.0 + 150.0 * (n - 0.5))) / 200.0;
        float b2 = (p.y - (1020.0 + 260.0 * (n2 - 0.5))) / 130.0;
        float b3 = (p.y - (1240.0 + 170.0 * (n - 0.5))) / 95.0;
        float band1 = exp(-b1 * b1);
        float band2 = exp(-b2 * b2) * 0.55;
        float band3 = exp(-b3 * b3) * 0.28;
        float wisp = smoothstep(0.30, 0.74, n * 0.68 + n2 * 0.42);
        float ca = clamp((band1 + band2 + band3) * wisp * cloudAmt * 0.92, 0.0, 0.92);
        col = mix(col, vec3(0.958, 0.936, 0.884), ca);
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
    // slow push-in around the impact point
    float z = 1.0 + 0.115 * smoothstep(0.0, 2.65, t);
    vec2 c = vec2(1920.0, 1180.0);
    vec2 q = c + (p - c) / z;
    // faint warm wash under fluid
    if (uDyeOn > 0.5 && t > 1.40) {
        vec2 uv = (q - c) / 1760.0 + 0.5;
        float lf = clamp((t - 1.4533) * 20.0, 0.0, uDyeLayers - 1.001);
        if (uv.x > 0.002 && uv.x < 0.998 && uv.y > 0.002 && uv.y < 0.998) {
            // warp coordinates for fine silky tendrils
            float wob = smoothstep(1.55, 2.30, t);
            vec2 warp = (vec2(fbm3(q * 0.0060 + vec2(2.3, 1.1)), fbm3(q * 0.0060 + vec2(9.1, 4.7))) - 0.5) * 0.024;
            vec2 wuv = uv + warp * wob;
            float d = dyeAt(wuv, lf);
            float d2 = dyeAt(wuv * 1.02 - 0.01, lf);
            float th = fbm4(q * vec2(0.0085, 0.0115) + vec2(t * 0.15, -t * 0.10));
            float th2 = fbm3(q * vec2(0.030, 0.034) + vec2(-t * 0.3, t * 0.2));
            float dd = d * (0.80 + 0.55 * (th - 0.5)) + 0.11 * (th - 0.5) + 0.05 * (th2 - 0.5) * smoothstep(0.05, 0.4, d);
            float fade = 1.0 - smoothstep(2.46, 2.94, t);
            float halo = smoothstep(0.0, 0.55, dd) * 0.26 * fade;
            float a = smoothstep(0.035, 0.80, dd) * 0.95 * fade;
            float core = smoothstep(0.35, 1.05, dd) * 0.55 * fade;
            // warm sepia halo, black ink body, slightly cool dense core
            col = mix(col, vec3(0.46, 0.37, 0.28), halo * 0.85);
            col = mix(col, warmInk(0.25 + 0.35 * th), a * 0.88);
            col = mix(col, vec3(0.035, 0.032, 0.030) + 0.03 * th2, core);
        }
        // particles of fine ink dust kicked loose around the bloom
        vec2 wq = q - c;
        float r = length(wq / vec2(1.35, 1.0));
        float ang = atan(wq.y, wq.x);
        float dustBand = smoothstep(190.0, 380.0, r) * (1.0 - smoothstep(360.0, 720.0, r));
        float dust = smoothstep(0.815, 0.94, vnoise(vec2(ang * 38.0, r * 0.021 - t * 0.6)));
        float fade = (1.0 - smoothstep(2.46, 2.94, t)) * smoothstep(1.5, 1.9, t);
        col = mix(col, vec3(0.10, 0.085, 0.07), dust * dustBand * fade * 0.45);
    }
    return col;
}

// ---------------------------------------------------------------------------
// Act IV : cloud passage and parting sky
// ---------------------------------------------------------------------------
vec3 cloudScene(vec2 p, float t) {
    vec2 q = p / 2160.0;
    vec3 base = vec3(0.930, 0.910, 0.862);
    vec2 w = vec2(fbm3(q * 2.1 + vec2(t * 0.10, 0.0)), fbm3(q * 2.1 + vec2(5.2, t * 0.13)));
    float c1 = fbm4(q * 3.1 + w * 1.8 + vec2(-t * 0.16, t * 0.05));
    float c2 = fbm3(q * 5.8 - w * 1.3 + vec2(t * 0.22, 3.0));
    float dens = smoothstep(0.34, 0.76, c1 * 0.70 + c2 * 0.30);
    vec3 col = mix(base, vec3(0.70, 0.67, 0.62), dens * 0.44);
    float hi = smoothstep(0.58, 0.90, c1 * 0.60 + (1.0 - c2) * 0.50);
    col = mix(col, vec3(0.975, 0.955, 0.915), hi * 0.48);

    float open = smoothstep(8.85, 10.15, t);
    vec2 rel = (p - vec2(1920.0, 1110.0)) / vec2(1180.0, 760.0);
    float rr = length(rel);
    // diffuse dawn glow behind the approaching dragon
    float glow = exp(-rr * rr * 1.5) * open;
    col = mix(col, vec3(0.905, 0.775, 0.585), glow * 0.34);
    // parted clouds: darker heavy flanks, brighter core
    float flank = smoothstep(0.52, 1.30, rr) * open;
    col = mix(col, vec3(0.36, 0.33, 0.295), flank * 0.40);
    float core = exp(-rr * rr * 8.0) * open;
    col = mix(col, vec3(0.99, 0.975, 0.94), core * 0.55);

    // half-veiled distant range
    if (open > 0.01) {
        float ry = 705.0 + 150.0 * (gPeaks(p.x * 0.00105 + 4.3, 13.0) - 0.42)
                 + 60.0 * (ridgeNoise(vec2(p.x * 0.004, 9.0)) - 0.42);
        float d = ry - p.y;
        float ma = smoothstep(-3.0, 5.0, d) * exp(-max(d, 0.0) / 260.0) * 0.27 * open;
        float tex = 0.72 + 0.28 * fbm3(vec2(p.x * 0.012, p.y * 0.02));
        col = mix(col, mix(vec3(0.23, 0.21, 0.19), vec3(0.50, 0.46, 0.40), tex * 0.5), ma);
    }

    // whiteout as the dragon enters the cloud bank
    float wh = smoothstep(7.60, 8.14, t) * (1.0 - 0.56 * smoothstep(8.85, 9.75, t));
    col = mix(col, vec3(0.970, 0.955, 0.918), wh * 0.90);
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
    vec3 col = mix(vec3(0.935, 0.915, 0.868), vec3(0.68, 0.65, 0.60), smoothstep(0.34, 0.74, streak) * (0.42 + 0.42 * r));
    col = mix(col, vec3(0.975, 0.960, 0.925), smoothstep(0.56, 0.88, s1 * 0.7 + s3 * 0.3) * 0.55);
    // warm gold streaks zipping past
    col += vec3(0.22, 0.15, 0.05) * smoothstep(0.74, 0.93, s2 * 0.6 + s3 * 0.45) * (0.35 + 0.35 * sin(a * 3.0 + t * 5.0));
    // rushing white tunnel core
    col = mix(col, vec3(0.985, 0.970, 0.940), exp(-r * r * 4.2) * 0.55);
    // dark heavy flanks
    col = mix(col, vec3(0.24, 0.22, 0.20), smoothstep(0.80, 1.85, r) * 0.58);
    return col;
}

void main() {
    vec2 p = gl_FragCoord.xy / uRes * vec2(3840.0, 2160.0);
    float t = uT;
    vec3 col = paperBase(p, t);

    // ---- landscape across acts II, III, VI, VII (and faintly under IV/V) ----
    bool wantLand = (t >= 2.40 && t < 8.25) || (t > 13.80);
    if (wantLand) {
        float zoom = 1.0, focusY = 1130.0, panX = 0.0, panY = 0.0;
        float reveal = 1.0, alphaMul = 1.0, nearFade = 0.0, sunAmt = 0.0, sunY = 1670.0, pineAmt = 1.0;
        if (t < 5.05) {
            float u = smoothstep(2.5, 5.0, t);
            zoom = 1.0 + 0.17 * smoothstep(2.5, 5.1, t);
            focusY = 1115.0 + 55.0 * u;
            panY = 22.0 * u;
            reveal = smoothstep(2.42, 4.05, t);
            sunAmt = smoothstep(3.15, 4.45, t);
            sunY = 1430.0 + 240.0 * smoothstep(3.05, 4.65, t);
            pineAmt = smoothstep(3.35, 4.25, t);
        } else if (t < 8.25) {
            float u1 = smoothstep(5.0, 6.15, t);
            float u2 = smoothstep(6.15, 7.8, t);
            zoom = mix(1.17, 1.035, u1) + 0.045 * u2;
            focusY = 1170.0 + 40.0 * u1 + 40.0 * u2;
            panX = 80.0 * sin((t - 5.0) * 0.85) + 150.0 * u2;
            panY = 18.0 * sin((t - 5.0) * 1.25);
            sunAmt = 0.95;
            sunY = 1670.0;
        } else if (t < 14.35) {
            // reset (used only while tunnel fades in)
            zoom = 1.13 - 0.10 * smoothstep(14.0, 15.6, t);
            focusY = 1080.0;
            reveal = 1.0;
            sunAmt = 0.55;
            sunY = 1540.0;
        } else {
            // Act VI -> VII
            float uPull = smoothstep(14.0, 15.6, t);
            float uSeal = smoothstep(16.6, 17.5, t);
            zoom = (1.14 - 0.115 * uPull) + 0.022 * smoothstep(15.6, 17.0, t) + 0.030 * smoothstep(17.0, 20.0, t);
            focusY = 1075.0 - 15.0 * uSeal;
            reveal = 1.0;
            alphaMul = mix(1.0, 0.58, smoothstep(14.7, 17.0, t));
            alphaMul *= 1.0 - 0.10 * smoothstep(17.0, 19.8, t);
            nearFade = smoothstep(14.9, 17.2, t);
            sunAmt = 0.55 * (1.0 - smoothstep(14.6, 16.4, t));
            sunY = 1540.0;
            pineAmt = 1.0 - 0.80 * smoothstep(15.0, 17.1, t);
        }
        col = landscape(p, t, zoom, focusY, panX, panY, reveal, alphaMul, nearFade, sunAmt, sunY, pineAmt);
    }

    // ---- Act I paper + fluid bloom ----
    if (t < 3.0) {
        vec3 a1 = act1Scene(p, t);
        float k = smoothstep(2.42, 2.98, t);
        col = mix(a1, col, k);
    }

    // ---- Act IV cloud bank ----
    if (t >= 7.55 && t < 12.25) {
        vec3 cl = cloudScene(p, t);
        float k = smoothstep(7.55, 8.16, t) * (1.0 - smoothstep(11.94, 12.16, t));
        col = mix(col, cl, k);
    }

    // ---- Act V cloud tunnel ----
    if (t >= 11.90 && t < 14.35) {
        vec3 tn = tunnelScene(p, t);
        float k = smoothstep(11.92, 12.16, t) * (1.0 - smoothstep(13.86, 14.26, t));
        col = mix(col, tn, k);
    }

    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
