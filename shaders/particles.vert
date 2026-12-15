uniform float uT;
uniform float uMode;      // 0 ink->mountains, 1 burst, 2 gold swirl, 3 roar sparks, 4 dissolve gold, 5 floating dust, 6 dissolve ink
uniform float uPxScale;   // physical pixels per 2160p page pixel
uniform vec2 uOrigin;
uniform float uT0;
uniform float uLife;
uniform float uSeed;
uniform float uGoldMix;
uniform float uSpeed;
uniform float uAlphaMul;
out vec3 vCol;
out float vAlpha;

const float PI = 3.14159265;
const float TAU = 6.2831853;

float h11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 curl2(vec2 p, float t) {
    return vec2(sin(p.y * 0.013 + t * 0.9) + 0.5 * sin(p.x * 0.021 - t * 1.3),
                cos(p.x * 0.011 - t * 0.7) + 0.5 * cos(p.y * 0.017 + t * 1.1));
}

void main() {
    float id = float(gl_VertexID);
    float sd = uSeed;
    float r1 = h11(id * 1.317 + sd + 0.11);
    float r2 = h11(id * 2.173 + sd + 3.27);
    float r3 = h11(id * 3.731 + sd + 5.41);
    float r4 = h11(id * 4.917 + sd + 8.63);
    float r5 = h11(id * 5.573 + sd + 1.29);
    float r6 = h11(id * 6.391 + sd + 4.77);
    float r7 = h11(id * 7.139 + sd + 9.13);
    float r8 = h11(id * 8.217 + sd + 2.53);
    float r9 = h11(id * 9.613 + sd + 7.07);

    vec2 pos = vec2(-9999.0, -9999.0);
    vec3 col = vec3(0.05, 0.045, 0.04);
    float alpha = 0.0;
    float size = 2.0;

    if (uMode < 0.5) {
        // ---------- Act II : ink cloud breaks into dust and settles into the mountain washes
        float arm = floor(r5 * 5.0);
        float ang = arm * 1.2566 + 0.55 * sin(r2 * 9.0 + arm * 2.1) + 0.9 * r2 + (uT - 2.40) * 1.25 * (0.55 + 0.45 * r3) + 0.45 * r1;
        float rad = 36.0 + 430.0 * pow(r1, 0.78);
        vec2 start = vec2(1920.0, 1180.0) + vec2(cos(ang) * rad * 1.28, sin(ang) * rad * 0.82);
        start += curl2(vec2(r4 * 380.0, r5 * 380.0), uT) * 85.0 * (r7 - 0.35);
        float x = 140.0 + 3560.0 * pow(r4, 0.94);
        float li = floor(r3 * 5.0);
        float base = mix(1370.0, 860.0, li / 4.0);
        float shift = li * 151.0;
        float ga = (x - (560.0 + shift)) / 330.0;
        float gb = (x - (1500.0 + shift * 0.6)) / 330.0;
        float gc = (x - (2440.0 + shift * 0.35)) / 320.0;
        float gd = (x - (3300.0 - shift * 0.4)) / 330.0;
        float peak = 0.0;
        peak = max(peak, 520.0 * exp(-ga * ga));
        peak = max(peak, 600.0 * exp(-gb * gb));
        peak = max(peak, 470.0 * exp(-gc * gc));
        peak = max(peak, 550.0 * exp(-gd * gd));
        float depth = (30.0 + 720.0 * pow(r6, 1.55)) * (0.38 + 0.62 * r8);
        vec2 target = vec2(x, base + peak * 0.70 - depth);
        float delay = r8 * 0.50;
        float prog = smoothstep(2.45 + delay * 0.40, 3.95 + delay * 0.22, uT);
        float e = prog * prog * (3.0 - 2.0 * prog);
        pos = mix(start, target, e);
        pos += curl2(vec2(r7 * 500.0, r8 * 500.0), uT * 1.3) * (1.0 - e) * 75.0 * sin(uT * 2.0 + id);
        pos += vec2(sin(uT * 0.8 + id * 0.1), cos(uT * 0.6 + id * 0.07)) * 4.0 * e;
        float appear = smoothstep(2.45, 2.78, uT);
        float settle = mix(1.0, 0.42, smoothstep(3.70, 4.45, uT));
        float fadeOut = 1.0 - smoothstep(4.80, 5.05, uT);
        alpha = appear * settle * fadeOut * (0.20 + 0.48 * r9) * (0.68 + 0.32 * sin(uT * 2.2 + id));
        col = mix(vec3(0.042, 0.038, 0.034), vec3(0.20, 0.165, 0.13), r8 * 0.7);
        size = 1.3 + 2.2 * pow(r6, 2.0);
    } else if (uMode < 1.5) {
        // ---------- radial ink burst (Act III eruption and Act IV splatter)
        float t0 = uT0 + r1 * uLife * 0.24;
        float dt = uT - t0;
        if (dt > 0.0 && dt < uLife) {
            float a = r2 * TAU;
            float sp = (240.0 + 1100.0 * pow(r3, 1.6)) * uSpeed;
            float drag = (1.0 - exp(-dt * 2.5)) / 2.5;
            vec2 dir = vec2(cos(a), sin(a) * 0.86);
            pos = uOrigin + dir * sp * drag;
            pos.y -= 150.0 * dt * dt;
            pos += curl2(vec2(r4 * 74.0, r5 * 74.0 + sd), uT * 1.7) * 150.0 * dt;
            float lp = dt / uLife;
            alpha = smoothstep(0.0, 0.05, dt) * pow(max(0.0, 1.0 - lp), 1.5) * (0.42 + 0.52 * r6);
            col = mix(vec3(0.040, 0.036, 0.033), vec3(0.21, 0.16, 0.11), r7 * 0.65);
            float gold = step(1.0 - uGoldMix, r8);
            col = mix(col, vec3(1.0, 0.79, 0.36), gold);
            alpha *= mix(1.0, 1.35, gold);
            size = (2.0 + 7.8 * pow(r9, 2.3)) * (1.0 - 0.45 * lp);
        }
    } else if (uMode < 2.5) {
        // ---------- ambient golden dust swirling around the rising dragon
        float env = smoothstep(5.45, 6.2, uT) * (1.0 - smoothstep(7.82, 8.06, uT));
        float ang = r1 * TAU + (uT - 5.4) * (0.22 + 0.5 * r2);
        float rad = 130.0 + 960.0 * pow(r3, 0.82);
        vec2 c = vec2(2040.0, 1310.0);
        pos = c + vec2(cos(ang) * rad * 1.08, sin(ang) * rad * 0.66 + 120.0 * sin(uT * 0.6 + r4 * TAU));
        alpha = env * (0.30 + 0.62 * r5) * (0.45 + 0.55 * sin(uT * 3.4 + id)) * uAlphaMul;
        col = mix(vec3(0.86, 0.60, 0.19), vec3(0.99, 0.86, 0.52), r6);
        size = 2.0 + 5.2 * pow(r7, 2.0);
    } else if (uMode < 3.5) {
        // ---------- roar sparks blasting outward with the shockwave
        float t0 = uT0 + r1 * uLife * 0.90;
        float dt = uT - t0;
        if (dt > 0.0 && dt < 0.95) {
            float a = r2 * TAU;
            float sp = (330.0 + 1650.0 * pow(r3, 1.6)) * uSpeed;
            float drag = (1.0 - exp(-dt * 2.0)) / 2.0;
            pos = uOrigin + vec2(cos(a), sin(a) * 0.9) * sp * drag;
            pos.y -= 80.0 * dt * dt;
            pos += curl2(vec2(r4 * 90.0, r5 * 90.0), uT * 2.2) * 230.0 * dt;
            alpha = smoothstep(0.0, 0.04, dt) * pow(max(0.0, 1.0 - dt / 0.95), 1.6) * (0.55 + 0.45 * r6) * (0.7 + 0.3 * sin(uT * 10.0 + id)) * uAlphaMul;
            col = mix(vec3(0.86, 0.58, 0.17), vec3(1.0, 0.88, 0.56), r7 * r7);
            size = 2.6 + 8.2 * pow(r8, 2.6);
        }
    } else if (uMode < 4.5) {
        // ---------- Act VI : golden scales dissolving along the enso circle
        float p = r1;
        float ts = uT0 + p * uLife + (r2 - 0.5) * 0.11;
        float age = uT - ts;
        if (age > 0.0 && age < 1.55) {
            float a = 2.42 - p * TAU * 0.983;
            vec2 radial = vec2(cos(a), sin(a));
            vec2 tangent = vec2(-sin(a), cos(a));
            vec2 base = vec2(1950.0, 1035.0) + radial * (690.0 + (r3 - 0.5) * 46.0);
            float outv = 18.0 + 120.0 * pow(r4, 1.5);
            float tanv = (r5 - 0.5) * 150.0;
            pos = base + radial * outv * age + tangent * (tanv * age + 28.0 * sin(age * 3.2 + id));
            pos.y += (45.0 + 80.0 * r6) * age + 18.0 * age * age;
            alpha = smoothstep(0.0, 0.045, age) * pow(max(0.0, 1.0 - age / 1.55), 1.55) * (0.62 + 0.38 * sin(id + age * 6.0)) * uAlphaMul;
            col = mix(vec3(0.80, 0.53, 0.14), vec3(1.0, 0.86, 0.50), r7 * r8 + 0.15);
            size = (2.2 + 6.2 * pow(r8, 2.5)) * (1.0 + 0.28 * age);
        }
    } else if (uMode < 5.5) {
        // ---------- Act VII : slow golden dust adrift in the quiet paper air
        float env = smoothstep(16.82, 17.5, uT) * (1.0 - 0.75 * smoothstep(19.82, 20.0, uT));
        float x = 800.0 + 2240.0 * r1 + 46.0 * sin(uT * 0.34 + id * 0.37);
        float y = 250.0 + 1660.0 * r2 + 26.0 * sin(uT * 0.46 + id * 0.61) + (uT - 17.0) * (8.0 + 22.0 * r3);
        pos = vec2(x, y);
        float tw = pow(0.5 + 0.5 * sin(uT * (1.1 + 2.2 * r4) + r5 * 31.0), 2.2);
        alpha = env * (0.36 + 0.60 * r6) * (0.30 + 0.70 * tw) * uAlphaMul;
        col = mix(vec3(0.78, 0.53, 0.16), vec3(0.97, 0.80, 0.42), r7);
        size = 1.9 + 4.8 * pow(r8, 2.6);
    } else {
        // ---------- Act VI : ink droplets / ink dust shed by the dissolving body
        float p = r1;
        float ts = uT0 + p * uLife + (r2 - 0.5) * 0.14;
        float age = uT - ts;
        if (age > 0.0 && age < 1.7) {
            float a = 2.42 - p * TAU * 0.983;
            vec2 radial = vec2(cos(a), sin(a));
            vec2 tangent = vec2(-sin(a), cos(a));
            vec2 base = vec2(1950.0, 1035.0) + radial * (690.0 + (r3 - 0.5) * 40.0);
            float outv = 10.0 + 90.0 * pow(r4, 1.4);
            float tanv = (r5 - 0.5) * 95.0;
            pos = base + radial * outv * age + tangent * (tanv * age + 20.0 * sin(age * 2.7 + id));
            pos.y += (20.0 + 46.0 * r6) * age - 22.0 * age * age;
            alpha = smoothstep(0.0, 0.05, age) * pow(max(0.0, 1.0 - age / 1.7), 1.4) * (0.28 + 0.42 * r7) * uAlphaMul;
            col = mix(vec3(0.035, 0.032, 0.029), vec3(0.20, 0.16, 0.12), r8 * 0.6);
            size = 1.6 + 5.2 * pow(r8, 2.6);
        }
    }

    vCol = col;
    vAlpha = clamp(alpha, 0.0, 1.0);
    gl_Position = vec4(pos / vec2(3840.0, 2160.0) * 2.0 - 1.0, 0.0, 1.0);
    gl_PointSize = (vAlpha > 0.002) ? max(1.8, size * uPxScale) : 0.0;
}
