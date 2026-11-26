shader_type spatial;
render_mode cull_back;

uniform sampler2D albedo_tex : source_color, filter_linear_mipmap;
uniform sampler2D mask_tex : filter_linear;
uniform vec3 skin_tint : source_color = vec3(0.612, 0.384, 0.220);
uniform vec3 hair_tint : source_color = vec3(0.094, 0.078, 0.071);

void fragment() {
	vec3 base = texture(albedo_tex, UV).rgb;
	vec3 m = texture(mask_tex, UV).rgb;
	float lum = dot(base, vec3(0.299, 0.587, 0.114));
	// Recolor by multiply so lips, eyes, and pores stay in the texture.
	vec3 skin_grade = skin_tint / vec3(0.62, 0.42, 0.32);
	vec3 color = mix(base, clamp(base * skin_grade, vec3(0.0), vec3(1.2)), clamp(m.r, 0.0, 1.0) * 0.82);
	float hair = 1.0 - max(m.r, max(m.g, m.b));
	if (hair > 0.72) {
		vec3 strands = hair_tint * clamp(0.45 + lum * 2.4, 0.35, 1.15);
		color = mix(base, strands, 0.86);
	}
	ALBEDO = color;
	ROUGHNESS = mix(0.62, 0.46, clamp(hair, 0.0, 1.0));
	SPECULAR = mix(0.2, 0.28, clamp(hair, 0.0, 1.0));
	METALLIC = 0.0;
}
