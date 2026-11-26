extends Node3D

const CharacterLook = preload("res://scripts/character_look.gd")

# Look-dev for the playable woman. One casual outfit, albedo kept, no metallic skin.
# The same grade is applied in dist/char/rig.mjs.

func _ready() -> void:
	_stage()
	var packed: PackedScene = load("res://models/player-female.glb")
	if packed == null:
		push_error("player-female.glb failed to load")
		return
	var actor := packed.instantiate()
	actor.name = "Actor"
	add_child(actor)
	CharacterLook.apply(actor)
	_pose(actor)
	_frame(actor)
	get_tree().create_timer(1.4).timeout.connect(_save_shot)

func _stage() -> void:
	var world := WorldEnvironment.new()
	var env := Environment.new()
	var sky := Sky.new()
	var sky_mat := ProceduralSkyMaterial.new()
	sky_mat.sky_top_color = Color(0.55, 0.68, 0.82)
	sky_mat.sky_horizon_color = Color(0.95, 0.82, 0.64)
	sky_mat.ground_horizon_color = Color(0.55, 0.46, 0.36)
	sky_mat.ground_bottom_color = Color(0.32, 0.28, 0.24)
	sky.sky_material = sky_mat
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.ambient_light_energy = 0.72
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.tonemap_exposure = 1.08
	env.ssao_enabled = true
	env.ssao_radius = 0.6
	env.ssao_intensity = 1.1
	env.glow_enabled = false
	env.volumetric_fog_enabled = false
	env.sdfgi_enabled = false
	world.environment = env
	add_child(world)

	var key := DirectionalLight3D.new()
	key.rotation_degrees = Vector3(-38, -48, 0)
	key.light_color = Color(1.0, 0.9, 0.74)
	key.light_energy = 1.25
	key.shadow_enabled = true
	key.shadow_bias = 0.02
	add_child(key)

	var fill := DirectionalLight3D.new()
	fill.rotation_degrees = Vector3(-18, 140, 0)
	fill.light_color = Color(0.72, 0.8, 0.92)
	fill.light_energy = 0.38
	fill.shadow_enabled = false
	add_child(fill)

	var ground := MeshInstance3D.new()
	var plane := PlaneMesh.new()
	plane.size = Vector2(12, 12)
	ground.mesh = plane
	var floor_mat := StandardMaterial3D.new()
	floor_mat.albedo_color = Color(0.62, 0.54, 0.42)
	floor_mat.roughness = 0.92
	floor_mat.metallic = 0.0
	ground.material_override = floor_mat
	add_child(ground)

	var cam := Camera3D.new()
	cam.name = "Shot"
	cam.fov = 32
	add_child(cam)
	cam.current = true

func _pose(actor: Node) -> void:
	var player := actor.find_child("AnimationPlayer", true, false) as AnimationPlayer
	if player == null:
		return
	var names := player.get_animation_list()
	var clip := ""
	for name in names:
		if String(name) == "TPose":
			clip = String(name)
			break
	if clip == "":
		return
	player.play(clip)
	player.seek(0.0, true)
	player.pause()

func _frame(actor: Node) -> void:
	var bounds := AABB()
	var found := false
	var stack: Array[Node] = [actor]
	while stack.size() > 0:
		var current: Node = stack.pop_back()
		if current is MeshInstance3D and current.visible:
			var mesh_node := current as MeshInstance3D
			if mesh_node.mesh != null:
				var piece: AABB = mesh_node.global_transform * mesh_node.mesh.get_aabb()
				if not found:
					bounds = piece
					found = true
				else:
					bounds = bounds.merge(piece)
		for child in current.get_children():
			stack.append(child)
	var cam := get_node("Shot") as Camera3D
	print("CHAR_BOUNDS ", bounds, " found=", found)
	cam.fov = 26.0
	cam.position = Vector3(0.85, 1.12, 3.15)
	cam.look_at(Vector3(0.0, 0.98, 0.0))

func _save_shot() -> void:
	var image := get_viewport().get_texture().get_image()
	if image == null:
		push_warning("No viewport image")
		return
	var path := "C:/Users/HomePC/playground/godot/reference/07-godot-character.png"
	var err := image.save_png(path)
	print("SAVED_SHOT ", err, " ", path)
