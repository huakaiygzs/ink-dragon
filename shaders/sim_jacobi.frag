in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uP;
uniform sampler2D uDiv;
uniform vec2 uRes;
void main() {
    vec2 e = 1.0 / uRes;
    float pL = texture(uP, vUv - vec2(e.x, 0.0)).x;
    float pR = texture(uP, vUv + vec2(e.x, 0.0)).x;
    float pB = texture(uP, vUv - vec2(0.0, e.y)).x;
    float pT = texture(uP, vUv + vec2(0.0, e.y)).x;
    float div = texture(uDiv, vUv).x;
    fragColor = vec4((pL + pR + pB + pT - div) * 0.25, 0.0, 0.0, 1.0);
}
