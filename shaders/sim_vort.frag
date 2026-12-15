in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uVel;
uniform vec2 uRes;
uniform float uDt;
uniform float uEps;
uniform float uDiss;
float curlAt(vec2 uv) {
    vec2 e = 1.0 / uRes;
    float L = texture(uVel, uv - vec2(e.x, 0.0)).y;
    float R = texture(uVel, uv + vec2(e.x, 0.0)).y;
    float B = texture(uVel, uv - vec2(0.0, e.y)).x;
    float T = texture(uVel, uv + vec2(0.0, e.y)).x;
    return 0.5 * ((R - L) - (T - B));
}
void main() {
    vec2 e = 1.0 / uRes;
    float w = curlAt(vUv);
    float wL = curlAt(vUv - vec2(e.x, 0.0));
    float wR = curlAt(vUv + vec2(e.x, 0.0));
    float wB = curlAt(vUv - vec2(0.0, e.y));
    float wT = curlAt(vUv + vec2(0.0, e.y));
    vec2 grad = vec2(abs(wR) - abs(wL), abs(wT) - abs(wB));
    grad /= max(length(grad), 1e-5);
    vec2 N = vec2(grad.y, -grad.x);
    vec2 force = uEps * w * N;
    vec2 v = texture(uVel, vUv).xy + force * uDt * 22.0;
    // tiny high-frequency seeding keeps the ink alive
    v *= uDiss;
    fragColor = vec4(v, 0.0, 0.0);
}
