extends SceneTree

func _initialize() -> void:
	var packed: PackedScene = load("res://models/player-female.glb")
	if packed == null:
		print("LOAD_FAIL")
		quit()
		return
	var node := packed.instantiate()
	get_root().add_child(node)
	_walk(node, 0)
	quit()

func _walk(n: Node, depth: int) -> void:
	var pad := ""
	for _i in depth:
		pad += "  "
	var extra := ""
	if n is MeshInstance3D:
		var mi := n as MeshInstance3D
		if mi.mesh != null:
			var aabb := mi.mesh.get_aabb()
			extra = " surfaces=%d local=%s scale=%s global=%s" % [mi.mesh.get_surface_count(), aabb, mi.scale, mi.global_transform * aabb]
			var mat := mi.get_active_material(0)
			extra += " class=%s" % (mat.get_class() if mat != null else "null")
			if mat is StandardMaterial3D:
				var sm := mat as StandardMaterial3D
				extra += " metal=%.2f rough=%.2f alb=%s" % [sm.metallic, sm.roughness, sm.albedo_texture != null]
	elif n is AnimationPlayer:
		var ap := n as AnimationPlayer
		extra = " anims=%s" % str(ap.get_animation_list())
	print(pad + n.name + " [" + n.get_class() + "]" + extra)
	for c in n.get_children():
		_walk(c, depth + 1)
