in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uVel;
uniform sampler2D uSrc;
uniform vec2 uRes;
uniform float uDt;
uniform float uDiss;
void main() {
    vec2 v = texture(uVel, vUv).xy;             // texels / second
    vec2 coord = vUv - uDt * v / uRes;           // semi-Lagrangian backtrace
    fragColor = texture(uSrc, coord) * uDiss;
}
