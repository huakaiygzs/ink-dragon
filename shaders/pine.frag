in vec2 vUv;
out vec4 fragColor;
float h11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vn(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
float fbm2p(vec2 p) { return 0.62 * vn(p) + 0.38 * vn(p * 2.07 + 7.1); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float sdSeg(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a, ba = b - a;
    float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    return length(pa - ba * h);
}
float trunkX(float y) { return 0.045 * sin(y * 3.1 + 0.5) - 0.115 * y + 0.022 * sin(y * 7.6 + 1.0) + 0.028; }
float trunkW(float y) { return mix(0.052, 0.011, pow(clamp(y / 0.95, 0.0, 1.0), 0.70)); }

void needlePad(inout float alpha, vec2 uv, vec2 C, float rx, float ry, float rotA, float seed) {
    vec2 l = rot(-rotA) * (uv - C);
    float rr = length(vec2(l.x / rx, l.y / ry));
    if (rr > 1.65) return;
    float ne = fbm2p(uv * 38.0 + vec2(seed * 7.1, seed * 3.3));
    float ne2 = vn(vec2(uv.x * 150.0, uv.y * 64.0) + seed);
    // softly rounded, slightly ragged ink mass
    float pad = smoothstep(1.08, 0.62, rr + 0.34 * (ne - 0.5) + 0.14 * (ne2 - 0.5));
    // radiating needle striations, subtle inside, stronger near the edge
    float ang = atan(l.y + 0.008, l.x);
    float stri = abs(sin(ang * 31.0 + 2.4 * ne + seed));
    float body = 0.84 + 0.16 * smoothstep(0.25, 0.75, stri);
    // feathery needle fringe outside the main pad
    float fringe = smoothstep(1.62, 1.0, rr) * smoothstep(0.54, 0.78, ne2) * 0.62;
    float lay = 0.82 + 0.18 * smoothstep(0.25, 0.75, ne);
    alpha = max(alpha, clamp((pad * body + fringe) * lay, 0.0, 1.0));
}

void main() {
    vec2 uv = vUv;
    float alpha = 0.0;
    // gnarled trunk
    float tx = 0.5 + trunkX(uv.y);
    float tw = trunkW(uv.y);
    float bark = vn(vec2(uv.x * 80.0, uv.y * 15.0));
    float bark2 = vn(vec2(uv.x * 150.0 + 3.0, uv.y * 30.0));
    float td = abs(uv.x - tx) - tw * (0.86 + 0.34 * bark);
    float trunk = smoothstep(0.0035, -0.0035, td) * smoothstep(0.0, 0.018, uv.y);
    trunk *= 0.82 + 0.18 * smoothstep(0.25, 0.7, bark2);
    alpha = max(alpha, trunk * 0.98);
    float root = length(vec2((uv.x - tx) / 0.10, (uv.y - 0.035) / 0.036)) - 1.0;
    alpha = max(alpha, smoothstep(0.08, -0.08, root) * 0.96);

    // sweeping boughs with layered ink needle pads
    for (int b = 0; b < 6; b++) {
        float fb = float(b);
        float hy = mix(0.25, 0.79, fb / 5.0) + 0.014 * sin(fb * 4.3);
        float side = (mod(fb, 2.0) < 0.5) ? -1.0 : 1.0;
        float len = mix(0.33, 0.14, fb / 5.0) * (0.84 + 0.30 * h11(fb * 3.1 + 2.0));
        vec2 A = vec2(0.5 + trunkX(hy), hy);
        vec2 B = vec2(A.x + side * len, hy + mix(0.035, 0.075, fb / 5.0) + 0.02 * sin(fb * 2.0));
        float bw = mix(0.014, 0.0045, fb / 5.0);
        float bd = sdSeg(uv, A, B) - bw * (0.82 + 0.34 * bark);
        alpha = max(alpha, smoothstep(0.004, -0.003, bd) * 0.96);
        float rxb = mix(0.150, 0.105, fb / 5.0);
        float ryb = mix(0.058, 0.044, fb / 5.0);
        // three overlapping pads per bough: tip, middle, and an under-tuft
        needlePad(alpha, uv, B + vec2(side * 0.020, 0.050), rxb, ryb, side * 0.10, fb * 2.3 + 1.0);
        needlePad(alpha, uv, mix(A, B, 0.62) + vec2(0.0, 0.036), rxb * 0.82, ryb * 0.88, -side * 0.08, fb * 2.3 + 4.0);
        needlePad(alpha, uv, B + vec2(-side * 0.035, 0.004), rxb * 0.66, ryb * 0.72, side * 0.18, fb * 2.3 + 7.0);
    }
    // crown tuft
    needlePad(alpha, uv, vec2(0.5 + trunkX(0.86) - 0.045, 0.905), 0.135, 0.056, -0.18, 31.0);
    needlePad(alpha, uv, vec2(0.5 + trunkX(0.86) + 0.065, 0.935), 0.130, 0.054, 0.22, 37.0);
    needlePad(alpha, uv, vec2(0.5 + trunkX(0.88), 0.972), 0.105, 0.045, 0.0, 41.0);

    alpha = clamp(alpha, 0.0, 1.0);
    if (alpha < 0.004) discard;
    vec3 col = mix(vec3(0.035, 0.032, 0.029), vec3(0.085, 0.074, 0.060), 0.28 * vn(uv * 55.0 + 2.0));
    fragColor = vec4(col, alpha);
}
