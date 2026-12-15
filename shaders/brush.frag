in float vU;
in float vT;
out vec4 fragColor;
uniform float uStrength;
void main() {
    float u = clamp(vU, 0.0, 1.0);
    float t = vT;
    float at = abs(t);
    float n1 = vnoise(vec2(t * 17.0 + 3.0, u * 5.0 + 0.4));
    float n2 = vnoise(vec2(t * 47.0 + 1.7, u * 12.0 + 2.2));
    float edgeN = 0.07 * (n1 - 0.5) + 0.045 * (n2 - 0.5);
    float core = smoothstep(1.0 + edgeN + 0.045, 1.0 + edgeN - 0.045, at);
    float halo = smoothstep(1.55, 0.95, at) * 0.22 * (0.40 + 0.60 * fbm3(vec2(t * 6.0, u * 10.0)));
    // flying-white dry brush marks -> stronger toward the tail and the outer bristles
    float dryness = smoothstep(0.16, 0.94, u) * 0.86 + 0.10 * smoothstep(0.55, 0.95, u);
    float streak = 0.56 * vnoise(vec2(t * 23.0 + 5.0, u * 4.5 + 1.2)) + 0.44 * vnoise(vec2(t * 59.0 + 2.0, u * 13.0));
    float edgeBoost = 0.20 * smoothstep(0.20, 0.95, at);
    float thr = 1.02 - dryness * 0.80;
    float gap = smoothstep(thr, thr + 0.15, streak + edgeBoost * dryness);
    gap *= smoothstep(0.015, 0.20, u) * (0.50 + 0.50 * smoothstep(0.0, 0.38, 1.0 - at));
    float alpha = core * (1.0 - 0.97 * gap);
    alpha = max(alpha, halo * (1.0 - 0.6 * gap));
    // pooled ink along the stroke edges
    float pool = smoothstep(0.78, 0.99, at) * core * (1.0 - gap) * 0.24;
    // ends: blunt brush landing, flicked release
    alpha *= smoothstep(0.0, 0.008, u) * smoothstep(1.0, 0.994, u);
    vec3 ink = mix(vec3(0.040, 0.036, 0.033), vec3(0.12, 0.10, 0.08), 0.22 * n2 + pool);
    fragColor = vec4(ink, clamp(alpha, 0.0, 1.0) * uStrength);
}
