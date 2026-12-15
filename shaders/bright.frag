in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uScene;
uniform float uThreshold;
void main() {
    vec3 c = texture(uScene, vUv).rgb;
    float l = max(max(c.r, c.g), c.b);
    vec3 b = max(c - uThreshold, 0.0) / max(1.0 - uThreshold, 0.001);
    // favour warm / golden and neutral speculars
    float w = smoothstep(uThreshold, 1.0, l);
    fragColor = vec4(b * w, 1.0);
}
