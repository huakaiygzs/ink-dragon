in vec2 vQ;
out vec4 fragColor;
uniform sampler2D uGlyphMo;
uniform sampler2D uGlyphLong;
uniform float uAlpha;
uniform float uSeed;
void main() {
    vec2 q = vQ;
    float rough = (fbm3(q * 6.5 + uSeed) - 0.5) * 0.075 + (vnoise(q * 24.0 + uSeed) - 0.5) * 0.035;
    float d = sdRoundBox(q, vec2(0.92), 0.15);
    float fill = smoothstep(0.035, -0.035, d + rough);
    if (fill < 0.002) discard;

    // simulated stone-stamp wear: tiny missing chips near edges and in the field
    float cn = vnoise(q * 34.0 + uSeed) * 0.55 + vnoise(q * 78.0 + uSeed * 2.0) * 0.45;
    float wearEdge = smoothstep(-0.38, 0.0, d);
    float chip = smoothstep(0.79, 0.92, cn + 0.12 * wearEdge);
    fill *= 1.0 - 0.88 * chip;

    // intaglio characters (white carved) : 墨 above, 龙 below
    vec2 uvTop = vec2(0.5 + q.x * 0.96, 0.5 + (q.y - 0.43) * 1.10);
    vec2 uvBot = vec2(0.5 + q.x * 1.02, 0.5 + (q.y + 0.46) * 1.16);
    float gTop = (uvTop.x > 0.02 && uvTop.x < 0.98 && uvTop.y > 0.02 && uvTop.y < 0.98) ? texture(uGlyphMo, uvTop).r : 0.0;
    float gBot = (uvBot.x > 0.02 && uvBot.x < 0.98 && uvBot.y > 0.02 && uvBot.y < 0.98) ? texture(uGlyphLong, uvBot).r : 0.0;
    float g = max(gTop, gBot);
    float carveNoise = 0.82 + 0.18 * vnoise(q * 50.0 + 3.0);
    float carve = smoothstep(0.34, 0.62, g * carveNoise);
    carve *= smoothstep(0.28, 0.05, abs(q.x)) * smoothstep(0.86, 0.74, abs(q.y));
    // thin carved border line (outer frame)
    float frame = smoothstep(0.030, 0.008, abs(sdRoundBox(q, vec2(0.845), 0.105)) - 0.012);
    carve = max(carve, frame * 0.82);

    // cinnabar pigment with cloudy variation and slightly darker pressed rim
    float pig = fbm3(q * 4.5 + 1.7 + uSeed);
    vec3 red = mix(vec3(0.62, 0.125, 0.075), vec3(0.80, 0.22, 0.13), pig);
    red *= 0.92 + 0.12 * vnoise(q * 18.0 + uSeed);
    red = mix(red, red * 0.72, smoothstep(-0.04, 0.06, d) * 0.55);
    vec3 paper = vec3(0.925, 0.885, 0.815) * (0.96 + 0.06 * pig);
    vec3 col = mix(red, paper, clamp(carve, 0.0, 1.0) * 0.93);
    // ink bleed halo on the paper just outside the stamp
    float halo = smoothstep(0.14, -0.02, d) * 0.22;
    float alpha = max(fill, halo * 0.6) * uAlpha;
    col = mix(vec3(0.78, 0.35, 0.24), col, smoothstep(0.0, fill + 0.05, fill));
    fragColor = vec4(col, alpha);
}
