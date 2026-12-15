in float vU;
in float vT;
out vec4 fragColor;
uniform float uStrength;
void main() {
    float u = clamp(vU, 0.0, 1.0);
    float t = vT;
    float at = abs(t);
    float n1 = vnoise(vec2(t * 15.0 + 3.0, u * 4.5 + 0.4));
    float n2 = vnoise(vec2(t * 43.0 + 1.7, u * 11.0 + 2.2));
    float n3 = vnoise(vec2(t * 88.0 + 0.7, u * 26.0 + 4.2));
    float edgeN = 0.09 * (n1 - 0.5) + 0.07 * (n2 - 0.5) + 0.035 * (n3 - 0.5);
    float core = smoothstep(1.0 + edgeN + 0.05, 1.0 + edgeN - 0.05, at);
    float halo = smoothstep(1.55, 0.95, at + 0.06 * (n1 - 0.5)) * 0.27 * (0.36 + 0.64 * fbm3(vec2(t * 5.0, u * 9.0)));
    // flying-white dry brush marks -> stronger toward the tail and the outer bristles
    float dryness = smoothstep(0.10, 0.93, u) * 0.88 + 0.10 * smoothstep(0.52, 0.95, u);
    float streak = 0.56 * vnoise(vec2(t * 21.0 + 5.0, u * 4.2 + 1.2)) + 0.44 * vnoise(vec2(t * 57.0 + 2.0, u * 12.0));
    float edgeBoost = 0.22 * smoothstep(0.15, 0.95, at);
    float thr = 1.02 - dryness * 0.80;
    float gap = smoothstep(thr, thr + 0.15, streak + edgeBoost * dryness);
    gap *= smoothstep(0.015, 0.16, u) * (0.48 + 0.52 * smoothstep(0.0, 0.42, 1.0 - at));
    float alpha = core * (1.0 - 0.97 * gap);
    alpha = max(alpha, halo * (1.0 - 0.55 * gap));
    // pooled ink along the stroke edges
    float pool = smoothstep(0.78, 0.99, at) * core * (1.0 - gap) * 0.24;
    // ends: blunt brush landing, flicked release
    alpha *= smoothstep(0.0, 0.008, u) * smoothstep(1.0, 0.994, u);
    float wet = fbm3(vec2(u * 3.6 + 1.2, t * 1.8));
    vec3 ink = mix(vec3(0.036, 0.033, 0.031), vec3(0.165, 0.130, 0.090), 0.30 * wet + 0.22 * n2 + pool * 0.8);
    ink = mix(ink, vec3(0.030, 0.028, 0.026), smoothstep(0.35, 0.9, core) * 0.35);
    fragColor = vec4(ink, clamp(alpha, 0.0, 1.0) * uStrength);
}
