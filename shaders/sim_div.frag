in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uVel;
uniform vec2 uRes;
void main() {
    vec2 e = 1.0 / uRes;
    float L = texture(uVel, vUv - vec2(e.x, 0.0)).x;
    float R = texture(uVel, vUv + vec2(e.x, 0.0)).x;
    float B = texture(uVel, vUv - vec2(0.0, e.y)).y;
    float T = texture(uVel, vUv + vec2(0.0, e.y)).y;
    float div = 0.5 * ((R - L) + (T - B));
    fragColor = vec4(div, 0.0, 0.0, 1.0);
}
