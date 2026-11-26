extends Node3D

const STATES: Array[String] = [
	"Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno",
	"Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu", "FCT", "Gombe", "Imo",
	"Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi", "Kogi", "Kwara", "Lagos", "Nasarawa",
	"Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara",
]
const PALM_STATES := {
	"Abia": true, "Akwa Ibom": true, "Anambra": true, "Bayelsa": true, "Cross River": true,
	"Delta": true, "Edo": true, "Imo": true, "Lagos": true, "Ogun": true, "Ondo": true, "Rivers": true,
}
const DRY_NORTH := {
	"Adamawa": true, "Bauchi": true, "Borno": true, "Gombe": true, "Jigawa": true, "Kaduna": true,
	"Kano": true, "Katsina": true, "Kebbi": true, "Sokoto": true, "Yobe": true, "Zamfara": true,
}

var state_index := STATES.find("Lagos")
var street: Node3D
var sun: DirectionalLight3D
var environment: Environment
var rain: GPUParticles3D
var caption: Label
var road_wet: ShaderMaterial
const CharacterLook = preload("res://scripts/character_look.gd")

func _ready() -> void:
	_build_stage()
	_show_state()

func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("ui_right") or event.is_action_pressed("ui_down"):
		state_index = (state_index + 1) % STATES.size()
		_show_state()
	elif event.is_action_pressed("ui_left") or event.is_action_pressed("ui_up"):
		state_index = (state_index - 1 + STATES.size()) % STATES.size()
		_show_state()

func _build_stage() -> void:
	var world := WorldEnvironment.new()
	environment = Environment.new()
	var sky := Sky.new()
	var sky_mat := ProceduralSkyMaterial.new()
	sky_mat.sky_top_color = Color(0.46, 0.66, 0.86)
	sky_mat.sky_horizon_color = Color(0.93, 0.78, 0.55)
	sky_mat.ground_horizon_color = Color(0.45, 0.4, 0.32)
	sky_mat.ground_bottom_color = Color(0.28, 0.25, 0.2)
	sky.sky_material = sky_mat
	environment.background_mode = Environment.BG_SKY
	environment.sky = sky
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	environment.ambient_light_energy = 0.85
	environment.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	environment.tonemap_exposure = 1.05
	environment.ssao_enabled = true
	environment.ssao_radius = 1.4
	environment.ssao_intensity = 1.6
	environment.glow_enabled = true
	environment.glow_intensity = 0.16
	environment.glow_bloom = 0.04
	environment.glow_hdr_threshold = 1.45
	environment.volumetric_fog_enabled = true
	environment.volumetric_fog_density = 0.006
	environment.volumetric_fog_albedo = Color(0.72, 0.74, 0.76)
	environment.sdfgi_enabled = true
	environment.sdfgi_use_occlusion = true
	world.environment = environment
	add_child(world)

	sun = DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-48, -35, 0)
	sun.light_energy = 1.12
	sun.light_color = Color(1.0, 0.94, 0.82)
	sun.shadow_enabled = true
	sun.shadow_bias = 0.03
	add_child(sun)

	var ground := MeshInstance3D.new()
	var plane := PlaneMesh.new()
	plane.size = Vector2(160, 160)
	ground.mesh = plane
	var dirt := StandardMaterial3D.new()
	dirt.albedo_color = Color(0.62, 0.52, 0.34)
	dirt.roughness = 0.92
	ground.material_override = dirt
	add_child(ground)

	var road := MeshInstance3D.new()
	var box := BoxMesh.new()
	box.size = Vector3(9.5, 0.16, 70)
	road.mesh = box
	road.position = Vector3(0, 0.08, 0)
	var wet := ShaderMaterial.new()
	var wet_shader := Shader.new()
	wet_shader.code = "shader_type spatial;\nrender_mode cull_back;\nuniform float wetness : hint_range(0.0, 1.0) = 0.7;\nvoid fragment() {\n\tvec2 p = UV * vec2(3.0, 16.0);\n\tfloat n = sin(p.x * 17.0) * sin(p.y * 11.0);\n\tn = n * 0.5 + 0.5;\n\tfloat pool = smoothstep(0.62, 0.84, n);\n\tALBEDO = vec3(0.22, 0.225, 0.23) * (1.0 - 0.1 * wetness - 0.04 * pool);\n\tROUGHNESS = mix(0.88, 0.42, wetness * (0.2 + pool * 0.5));\n\tMETALLIC = 0.0;\n\tSPECULAR = 0.18;\n}\n"
	wet.shader = wet_shader
	wet.set_shader_parameter("wetness", 0.72)
	road_wet = wet
	road.material_override = wet
	add_child(road)
	var cross := MeshInstance3D.new()
	var cross_mesh := BoxMesh.new()
	cross_mesh.size = Vector3(70, 0.16, 9.5)
	cross.mesh = cross_mesh
	cross.position = Vector3(0, 0.09, -4)
	cross.material_override = wet
	add_child(cross)

	rain = GPUParticles3D.new()
	var rain_mesh := QuadMesh.new()
	rain_mesh.size = Vector2(0.03, 0.55)
	var rain_mat := StandardMaterial3D.new()
	rain_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	rain_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	rain_mat.albedo_color = Color(0.75, 0.82, 0.9, 0.45)
	rain_mesh.material = rain_mat
	rain.draw_pass_1 = rain_mesh
	var process := ParticleProcessMaterial.new()
	process.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	process.emission_box_extents = Vector3(28, 1, 28)
	process.direction = Vector3(0.15, -1, 0.05)
	process.spread = 8
	process.initial_velocity_min = 14
	process.initial_velocity_max = 18
	process.gravity = Vector3(0, -12, 0)
	rain.process_material = process
	rain.amount = 900
	rain.lifetime = 1.3
	rain.position = Vector3(0, 16, 0)
	rain.visibility_aabb = AABB(Vector3(-40, -20, -40), Vector3(80, 40, 80))
	add_child(rain)

	var camera := Camera3D.new()
	camera.position = Vector3(10.4, 1.85, 11.2)
	camera.current = true
	add_child(camera)
	camera.look_at(Vector3(7.2, 1.15, 8.0))

	street = Node3D.new()
	street.name = "Street"
	add_child(street)

	var layer := CanvasLayer.new()
	caption = Label.new()
	caption.offset_left = 24
	caption.offset_top = 18
	caption.add_theme_font_size_override("font_size", 28)
	layer.add_child(caption)
	var hint := Label.new()
	hint.text = "Lagos look block. Arrows preview the other states. The market and danfo stay in Lagos."
	hint.offset_left = 24
	hint.offset_top = 58
	hint.add_theme_font_size_override("font_size", 16)
	layer.add_child(hint)
	add_child(layer)

func _show_state() -> void:
	var state := STATES[state_index]
	for child in street.get_children():
		child.queue_free()
	_place_shared(state)
	var extra := ""
	if state == "Lagos":
		_place_lagos()
		extra = "  ·  Lagos market and danfo"
	elif PALM_STATES.has(state):
		extra = "  ·  coastal palms"
	elif DRY_NORTH.has(state):
		extra = "  ·  drier harmattan light"
	caption.text = "%s   %d / %d%s" % [state, state_index + 1, STATES.size(), extra]
	_apply_climate(state)

func _apply_climate(state: String) -> void:
	var dry := DRY_NORTH.has(state)
	environment.volumetric_fog_density = 0.008 if dry else 0.0035
	environment.volumetric_fog_albedo = Color(0.72, 0.64, 0.5) if dry else Color(0.7, 0.76, 0.8)
	environment.adjustment_enabled = true
	environment.adjustment_saturation = 0.82 if dry else 1.0
	sun.light_color = Color(1.0, 0.78, 0.52) if dry else Color(1.0, 0.86, 0.62)
	rain.amount = 80 if dry else 180
	if road_wet:
		road_wet.set_shader_parameter("wetness", 0.28 if dry else 0.72)

func _place_shared(state: String) -> void:
	var buildings: Array[String] = [
		"res://models/kits/building_shop.glb",
		"res://models/kits/building_columns.glb",
		"res://models/kits/building_balcony.glb",
		"res://models/kits/building_shop.glb",
		"res://models/kits/building_columns.glb",
		"res://models/kits/building_balcony.glb",
	]
	for i in buildings.size():
		var side := -1.0 if i % 2 == 0 else 1.0
		_spawn("res://models/kits/tree.glb", Vector3(side * 9.5, 0, -28 + i * 10), 0.2 * i, 1.0)
		_spawn(buildings[i], Vector3(side * 18.0, 0, -24 + i * 9), PI if side > 0 else 0, 1.0)
	_spawn("res://models/kits/building_tower.glb", Vector3(28, 0, -38), 0.4, 1.0)
	_spawn("res://models/blender/naija_duplex.glb", Vector3(-28, 0, 20), 0.6, 1.0)
	if PALM_STATES.has(state):
		for i in 4:
			_spawn("res://models/kits/palm.glb", Vector3(-13 if i < 2 else 13, 0, -12 + (i % 2) * 18), 0.4, 1.0)
			_spawn("res://models/blender/naija_palm.glb", Vector3(-22 if i < 2 else 22, 0, -4 + (i % 2) * 16), 0.2, 1.0)
	_spawn("res://models/kits/taxi.glb", Vector3(-2.2, 0.2, 8), 0, 1.0)
	_spawn("res://models/kits/truck.glb", Vector3(2.4, 0.2, -12), PI, 1.0)
	_spawn("res://models/kits/keke.glb", Vector3(-2.6, 0.2, 18), 0.2, 1.0)
	_spawn("res://models/blender/naija_keke.glb", Vector3(3.2, 0.2, 4), PI, 1.0)
	_spawn("res://models/kits/sportscar.glb", Vector3(-3.0, 0.2, -2), 0.1, 1.0)
	_spawn("res://models/kits/lod/animal_goat_lod0.glb", Vector3(7.2, 0, 6), 1.2, 1.0)
	_spawn("res://models/kits/lod/animal_dog_lod0.glb", Vector3(-7.0, 0, 12), -0.6, 1.0)
	_spawn("res://models/kits/lod/animal_chicken_lod0.glb", Vector3(8.0, 0, 10), 0.4, 1.0)
	_spawn("res://models/kits/lod/animal_cow_lod0.glb", Vector3(14, 0, -16), 2.4, 1.0)
	_spawn("res://models/kits/lod/animal_kob_lod0.glb", Vector3(-14, 0, 22), 0.8, 1.0)
	_spawn("res://models/kits/deer.glb", Vector3(16, 0, 24), -1.0, 1.0)
	_spawn("res://models/player-female.glb", Vector3(7.2, 0.0, 8.0), 2.4, 1.0)
	for z in [-22.0, -6.0, 10.0, 24.0]:
		_spawn("res://models/kits/streetlight.glb", Vector3(-5.4, 0, z), 0, 1.0)
		_spawn("res://models/kits/streetlight.glb", Vector3(5.4, 0, z + 4.0), PI, 1.0)

func _place_lagos() -> void:
	_spawn("res://models/blender/lagos_market.glb", Vector3(-16, 0, -6), PI * 0.5, 1.0)
	_spawn("res://models/kits/danfo.glb", Vector3(0.4, 0.2, -6), PI, 1.0)
	_spawn("res://models/blender/naija_danfo.glb", Vector3(1.6, 0.2, 14), 0.2, 1.0)
	_spawn("res://models/kits/boat.glb", Vector3(-36, 0, 10), 0.8, 1.0)
	_spawn("res://models/kits/heli.glb", Vector3(10, 18, -32), 0.5, 1.0)
	_spawn("res://models/blender/npcs/npc_market_mama.glb", Vector3(-12, 0, 1), 0.5, 1.0)
	_spawn("res://models/blender/npcs/npc_agbero.glb", Vector3(2.4, 0, -3), 2.2, 1.0)
	_spawn("res://models/blender/npcs/npc_lastma_officer.glb", Vector3(-1.4, 0, 3), 1.1, 1.0)
	_spawn("res://models/blender/npcs/npc_lagos_man.glb", Vector3(6.5, 0, 3), -0.7, 1.0)
	_spawn("res://models/blender/npcs/npc_lekki_lady.glb", Vector3(-8, 0, 7), 0.9, 1.0)

func _spawn(path: String, pos: Vector3, yaw: float, scale: float) -> void:
	var packed: PackedScene = load(path)
	if packed == null:
		push_warning("Missing model: %s" % path)
		return
	var node := packed.instantiate()
	node.position = pos
	node.rotation.y = yaw
	node.scale = Vector3.ONE * scale
	if path.ends_with("player-female.glb"):
		CharacterLook.apply(node)
	else:
		_tune(node)
	street.add_child(node)

func _tune(node: Node) -> void:
	if node is MeshInstance3D:
		var mesh_node := node as MeshInstance3D
		var mesh := mesh_node.mesh
		if mesh != null:
			for surface in mesh.get_surface_count():
				var mat := mesh_node.get_active_material(surface)
				if mat is StandardMaterial3D:
					var source := mat as StandardMaterial3D
					var tuned := source.duplicate() as StandardMaterial3D
					var arrays: Array = mesh.surface_get_arrays(surface)
					var colors = arrays[Mesh.ARRAY_COLOR]
					if colors is PackedColorArray and colors.size() > 0:
						tuned.vertex_color_use_as_albedo = true
					if tuned.emission_enabled and tuned.emission_energy_multiplier > 0.4:
						tuned.emission_energy_multiplier = 0.4
					mesh_node.set_surface_override_material(surface, tuned)
	for child in node.get_children():
		_tune(child)
