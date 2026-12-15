in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform vec2 uRes;
uniform float uT;
uniform float uBloomAmt;
void main() {
    vec3 c = texture(uScene, vUv).rgb;
    vec3 bl = texture(uBloom, vUv).rgb;
    c += bl * uBloomAmt;
    vec2 p = vUv * uRes;                 // physical pixels for fine grain
    vec2 pg = vUv * vec2(3840.0, 2160.0); // logical page coordinates
    // xuan paper: fine tooth + long fibres + cloudy tone
    float grain = hash21(floor(p) + vec2(17.0, 43.0)) - 0.5;
    float tooth = vnoise(p * 0.55) - 0.5;
    float fibreA = vnoise(vec2(pg.x * 0.018, pg.y * 0.62) + 3.1);
    float fibreB = vnoise(vec2(pg.x * 0.75, pg.y * 0.022) + 9.7);
    float fibre = smoothstep(0.60, 0.86, fibreA * fibreB * 1.85);
    float cloud = fbm3(pg * 0.0016 + 4.2) - 0.5;
    float lum = dot(c, vec3(0.299, 0.587, 0.114));
    float paperMask = smoothstep(0.35, 0.85, lum);
    c *= 1.0 + 0.030 * cloud * paperMask;
    c += vec3(0.016, 0.013, 0.009) * tooth * paperMask;
    c += vec3(0.028, 0.024, 0.018) * grain * (0.35 + 0.65 * paperMask);
    c -= vec3(0.040, 0.035, 0.026) * fibre * paperMask;
    // soft warm halation in bright areas
    c += vec3(0.011, 0.008, 0.002) * smoothstep(0.84, 1.0, lum) * paperMask;
    // gentle filmic grade
    c = pow(clamp(c, 0.0, 1.0), vec3(0.985, 0.99, 1.005));
    // vignette
    vec2 v = vUv - 0.5;
    float vig = 1.0 - dot(v, v) * 0.46;
    c *= clamp(vig, 0.62, 1.0);
    // fine edge falloff
    c *= 1.0 - 0.06 * smoothstep(0.35, 0.52, max(abs(v.x), abs(v.y)));
    fragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}
