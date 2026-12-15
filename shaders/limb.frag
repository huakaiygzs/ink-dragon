in vec3 vLocal;
in vec2 vSU;
out vec4 fragColor;
uniform float uT;
uniform float uGild;
uniform float uAlpha;

vec3 goldL(float shade, float spec) {
    vec3 dark = vec3(0.20, 0.105, 0.028);
    vec3 mid = vec3(0.72, 0.475, 0.135);
    vec3 hi = vec3(1.0, 0.835, 0.47);
    vec3 wh = vec3(1.0, 0.975, 0.88);
    vec3 c = mix(dark, mid, smoothstep(0.0, 0.55, shade));
    c = mix(c, hi, smoothstep(0.55, 0.95, shade));
    c = mix(c, wh, clamp(spec, 0.0, 1.0));
    return c;
}

void main() {
    float sd = length(vec2(max(abs(vLocal.x) - vLocal.z, 0.0), vLocal.y)) - 1.0;
    float fill = smoothstep(0.09, -0.09, sd);
    if (fill < 0.003) discard;
    float across = clamp(vLocal.y, -1.0, 1.0);
    float core = sqrt(max(0.0, 1.0 - across * across));
    float u = vSU.y;
    float style = vSU.x;
    vec3 ink = mix(vec3(0.026, 0.023, 0.021), vec3(0.150, 0.115, 0.075), 0.32 + 0.40 * core);

    if (style < 0.5) {
        // scaled limb tube: golden scales over living ink
        vec2 gu = vec2(u * 13.0, across * 2.4);
        gu.x += mod(floor(gu.y), 2.0) * 0.5;
        vec2 cell = floor(gu);
        vec2 f = fract(gu) - 0.5;
        float rr = length(vec2(f.x, f.y + 0.13));
        float edge = smoothstep(0.42, 0.66, rr);
        vec2 ln = normalize(vec2(f.x, f.y + 0.10) + vec2(1e-5));
        float diff = 0.55 + 0.45 * clamp(dot(ln, normalize(vec2(-0.45, 0.85))), -1.0, 1.0);
        float spec = pow(clamp(dot(ln, normalize(vec2(-0.3, 0.95))), 0.0, 1.0), 8.0);
        float cr = hash21(cell + 4.7);
        float glint = pow(0.5 + 0.5 * sin(u * 46.0 - uT * 5.0 + cr * 21.0), 10.0);
        vec3 gcol = goldL(diff * (1.0 - 0.32 * edge), spec * (1.0 - 0.8 * edge) + glint * 0.35, 1.0);
        gcol *= 0.88 + 0.18 * cr;
        vec3 icol = ink * (0.72 + 0.52 * diff) * (1.0 - 0.48 * edge);
        icol += vec3(0.07, 0.056, 0.036) * spec * (1.0 - edge);
        vec3 col = mix(icol, gcol, clamp(uGild, 0.0, 1.0));
        col = mix(col, ink * 0.65, edge * 0.30 * uGild);
        col *= 0.70 + 0.34 * core;
        fragColor = vec4(col, fill * uAlpha);
    } else if (style < 1.5) {
        // talon: ivory root turning into burnished gold toward the needle tip
        float shade = 0.52 + 0.42 * core + 0.10 * smoothstep(0.0, 0.6, u);
        vec3 gold = goldL(shade, 0.20 + 0.50 * core * core + 0.20 * smoothstep(0.6, 1.0, u));
        vec3 rootC = mix(vec3(0.10, 0.08, 0.055), vec3(0.55, 0.42, 0.20), smoothstep(0.0, 0.35, u));
        vec3 col = mix(rootC, gold, smoothstep(0.08, 0.48, u));
        col *= 0.74 + 0.34 * core;
        fragColor = vec4(col, fill * uAlpha);
    } else {
        // ink streamer (tail / mane)
        float n = fbm3(vec2(u * 9.0 - uT * 1.25, across * 2.2));
        float dry = vnoise(vec2(u * 24.0 - uT * 2.2, across * 7.0));
        vec3 col = mix(vec3(0.028, 0.025, 0.023), vec3(0.17, 0.13, 0.085), 0.28 + 0.36 * core + 0.26 * (n - 0.5));
        vec3 gold = goldL(0.50 + 0.38 * core, 0.22 * core + 0.14);
        col = mix(col, gold, uGild * smoothstep(0.45, 0.92, core * 0.7 + 0.3 * n) * 0.55);
        float al = fill * uAlpha * (0.58 + 0.42 * smoothstep(0.25, 0.72, dry));
        fragColor = vec4(col, al);
    }
}
