in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uSrc;
uniform vec2 uRes;
uniform vec2 uPoint;
uniform float uRadius;
uniform float uMode; // 0: additive vector, 1: vortex, 2: dye/scalar add, 3: radial jet
uniform vec4 uVal;
void main() {
    vec2 d = vUv - uPoint;
    vec2 da = d * vec2(uRes.x / uRes.y, 1.0);
    float r2 = dot(da, da);
    float g = exp(-r2 / (uRadius * uRadius));
    vec4 c = texture(uSrc, vUv);
    if (uMode < 0.5) {
        c.xy += uVal.xy * g;
    } else if (uMode < 1.5) {
        vec2 p = vec2(da.y, -da.x);
        c.xy += p * (uVal.x * g * 0.5 / uRadius);
    } else if (uMode < 2.5) {
        c.x += uVal.x * g;
    } else {
        vec2 dir = da / max(length(da), 1e-5);
        c.xy += dir * uVal.x * g;
    }
    fragColor = c;
}
