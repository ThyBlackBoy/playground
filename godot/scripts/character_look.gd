extends RefCounted

# Shared with the browser shader in dist/char/rig.mjs.
# The imported body is metallic 0.5, which reads as gold. This keeps the albedo,
# warms the skin, and darkens the hair. Extra outfit shells stay hidden here
# because the Mixamo texture already has her clothes.

static func apply(actor: Node) -> void:
	var shader := load("res://shaders/character_skin.gdshader") as Shader
	var albedo := load("res://models/player-female_Ch03_1001_Diffuse.png") as Texture2D
	var mask := load("res://models/player-mask.png") as Texture2D
	var skin := ShaderMaterial.new()
	skin.shader = shader
	skin.set_shader_parameter("albedo_tex", albedo)
	skin.set_shader_parameter("mask_tex", mask)
	var stack: Array[Node] = [actor]
	while stack.size() > 0:
		var current: Node = stack.pop_back()
		if current is MeshInstance3D:
			var mesh_node := current as MeshInstance3D
			var label := String(mesh_node.name).to_lower()
			if label.contains("outfit_"):
				mesh_node.visible = false
			elif mesh_node.mesh != null:
				for surface in mesh_node.mesh.get_surface_count():
					mesh_node.set_surface_override_material(surface, skin)
		for child in current.get_children():
			stack.append(child)
