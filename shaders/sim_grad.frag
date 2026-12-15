in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uVel;
uniform sampler2D uP;
uniform vec2 uRes;
void main() {
    vec2 e = 1.0 / uRes;
    float pL = texture(uP, vUv - vec2(e.x, 0.0)).x;
    float pR = texture(uP, vUv + vec2(e.x, 0.0)).x;
    float pB = texture(uP, vUv - vec2(0.0, e.y)).x;
    float pT = texture(uP, vUv + vec2(0.0, e.y)).x;
    vec2 v = texture(uVel, vUv).xy;
    v -= 0.5 * vec2(pR - pL, pT - pB);
    fragColor = vec4(v, 0.0, 0.0);
}
