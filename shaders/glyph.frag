in vec2 vUv;
in vec2 vCanvas;
out vec4 fragColor;
uniform sampler2D uGlyph;
uniform sampler2D uCover;
uniform float uDone;   // 0..1 fills any glyph area not reached by the coarse reveal capsules
uniform float uSeed;
void main() {
    float gm = texture(uGlyph, vUv).r;
    if (gm < 0.003) discard;
    float cov = texture(uCover, vCanvas).r;
    float rev = smoothstep(0.18, 0.58, cov);
    rev = max(rev, smoothstep(0.35, 1.0, uDone));
    // brush-like ink: subtle flying-white streaks and edge erosion, kept readable
    float n1 = vnoise(vUv * vec2(21.0, 27.0) + uSeed);
    float n2 = vnoise(vUv * vec2(64.0, 70.0) + uSeed * 1.7);
    float streak = vnoise(vec2((vUv.x + vUv.y) * 34.0 + uSeed, (vUv.x - vUv.y) * 240.0 + uSeed));
    float side = smoothstep(0.20, 0.62, abs(vUv.x - 0.5) + 0.4 * abs(vUv.y - 0.5));
    float dry = smoothstep(0.52, 0.80, streak * 0.60 + n2 * 0.42) * side;
    float a = gm * rev;
    a *= 1.0 - 0.42 * dry;
    a *= 0.90 + 0.10 * n1;
    // wet ink halo hugging the stroke
    vec2 e = vec2(0.0085);
    float g2 = max(max(texture(uGlyph, vUv + e.xy).r, texture(uGlyph, vUv + e.xy * vec2(-1.0, 1.0)).r),
                   max(texture(uGlyph, vUv + e.xy * vec2(1.0, -1.0)).r, texture(uGlyph, vUv - e.xy).r));
    float halo = clamp(g2 * 1.05 - gm * 0.55, 0.0, 1.0) * 0.30 * rev;
    float finalA = clamp(max(a, halo), 0.0, 1.0);
    vec3 ink = mix(vec3(0.040, 0.036, 0.033), vec3(0.13, 0.11, 0.085), 0.22 * n1 + 0.20 * g2 * (1.0 - gm));
    fragColor = vec4(ink, finalA);
}
