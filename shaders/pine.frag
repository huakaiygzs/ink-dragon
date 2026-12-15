#version 330 core
in vec2 vUv;
out vec4 fragColor;
float h11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vn(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float sdSeg(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a, ba = b - a;
    float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    return length(pa - ba * h);
}
float trunkX(float y) { return 0.035 * sin(y * 3.4 + 0.4) - 0.10 * y + 0.022 * sin(y * 8.5 + 1.0) + 0.02; }
float trunkW(float y) { return mix(0.042, 0.009, pow(clamp(y / 0.95, 0.0, 1.0), 0.72)); }
void main() {
    vec2 uv = vUv;
    float alpha = 0.0;
    // gnarled trunk with dry-brush bark
    float tx = 0.5 + trunkX(uv.y);
    float tw = trunkW(uv.y);
    float bark = vn(vec2(uv.x * 85.0, uv.y * 16.0));
    float bark2 = vn(vec2(uv.x * 160.0 + 3.0, uv.y * 34.0));
    float td = abs(uv.x - tx) - tw * (0.86 + 0.34 * bark);
    float trunk = smoothstep(0.0035, -0.0035, td);
    trunk *= smoothstep(0.0, 0.018, uv.y) * smoothstep(1.0, 0.995, uv.y);
    trunk *= 0.80 + 0.20 * smoothstep(0.25, 0.7, bark2);
    alpha = max(alpha, trunk * 0.97);
    // root flare
    float root = length(vec2((uv.x - tx) / 0.085, (uv.y - 0.035) / 0.035)) - 1.0;
    alpha = max(alpha, smoothstep(0.08, -0.08, root) * 0.95);

    // sweeping branches with layered needle pads (classic Huangshan pine)
    for (int b = 0; b < 7; b++) {
        float fb = float(b);
        float hy = mix(0.24, 0.80, fb / 6.0) + 0.012 * sin(fb * 4.3);
        float side = (mod(fb, 2.0) < 0.5) ? -1.0 : 1.0;
        float len = mix(0.31, 0.13, fb / 6.0) * (0.82 + 0.32 * h11(fb * 3.1 + 2.0));
        vec2 A = vec2(0.5 + trunkX(hy), hy);
        vec2 B = vec2(A.x + side * len, hy + mix(0.045, 0.085, fb / 6.0));
        float bw = mix(0.012, 0.0038, fb / 6.0);
        float bd = sdSeg(uv, A, B) - bw * (0.85 + 0.3 * bark);
        alpha = max(alpha, smoothstep(0.004, -0.003, bd) * 0.95);
        for (int p = 0; p < 2; p++) {
            float fp = float(p);
            vec2 C = mix(A, B, p == 0 ? 1.0 : 0.60);
            C.y += p == 0 ? 0.036 : 0.028;
            C.x += -side * 0.018;
            vec2 l = rot(side * (0.10 + 0.05 * fp)) * (uv - C);
            float rx = (p == 0 ? 0.138 : 0.100) * (0.85 + 0.32 * h11(fb * 7.1 + fp * 3.3));
            float ry = (p == 0 ? 0.050 : 0.041);
            float rr = length(vec2(l.x / rx, l.y / ry));
            float ne = vn(uv * 75.0 + vec2(fb * 13.0, fp * 7.0));
            float ne2 = vn(vec2(uv.x * 150.0, uv.y * 60.0) + fb);
            float pad = smoothstep(1.10, 0.60, rr + 0.38 * (ne - 0.5) + 0.16 * (ne2 - 0.5));
            // radiating needle striations, denser toward the branch underside
            float ang = atan(l.y + 0.012, l.x);
            float stri = abs(sin(ang * 42.0 + 2.6 * ne + fb * 1.3));
            pad *= 0.52 + 0.48 * smoothstep(0.20, 0.72, stri);
            // feathery fringe outside the pad
            float fringe = smoothstep(1.55, 1.0, rr) * smoothstep(0.62, 0.80, ne2) * 0.55;
            alpha = max(alpha, clamp(pad + fringe, 0.0, 1.0));
        }
    }
    // a crown tuft
    for (int t = 0; t < 2; t++) {
        float ft = float(t);
        vec2 C = vec2(0.5 + trunkX(0.86) + (ft == 0.0 ? -0.06 : 0.075), 0.90 + 0.02 * ft);
        vec2 l = rot(ft == 0.0 ? -0.25 : 0.25) * (uv - C);
        float rr = length(vec2(l.x / 0.13, l.y / 0.055));
        float ne = vn(uv * 80.0 + ft * 11.0);
        float pad = smoothstep(1.12, 0.60, rr + 0.38 * (ne - 0.5));
        float ang = atan(l.y + 0.01, l.x);
        pad *= 0.55 + 0.45 * smoothstep(0.2, 0.7, abs(sin(ang * 40.0 + 2.0 * ne)));
        alpha = max(alpha, pad);
    }
    alpha = clamp(alpha, 0.0, 1.0);
    if (alpha < 0.003) discard;
    fragColor = vec4(0.04, 0.036, 0.032, alpha);
}
