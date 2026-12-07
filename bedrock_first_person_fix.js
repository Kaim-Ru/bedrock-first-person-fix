(() => {
  const PLUGIN_ID = "bedrock_first_person_fix";
  const PLUGIN_INFO = {
    title: "Bedrock First Person Preview Fix",
    author: "KaimRu",
    description:
      'Adds an in-game accurate "Item 1st Person" option to the Bedrock Animation Mode dropdown.',
    icon: "videocam",
    version: "1.0.0",
    min_version: "4.12.0",
    variant: "both",
    tags: ["Minecraft: Bedrock Edition", "Animation"],
  };

  const ACCURATE_MODE = "attachable_first_accurate";
  const NATIVE_FIRST_PERSON = "attachable_first";
  const ACCURATE_MODE_LABEL = "Item 1st Person (Accurate)";

  const BLOCK_SIZE = 16;
  const PLAYER_SCALE = 0.9375;
  const PLAYER_EYE_HEIGHT_IN_BLOCKS = 1.62;
  const PLAYER_ROOT_LIFT_IN_BLOCKS = 1 / 128;
  const PLAYER_BODY_PIVOT_HEIGHT = 24;
  const EYE_HEIGHT = PLAYER_EYE_HEIGHT_IN_BLOCKS * BLOCK_SIZE;
  const ROOT_LIFT = PLAYER_ROOT_LIFT_IN_BLOCKS * BLOCK_SIZE;
  const BOUND_ROOT_OFFSET = [0, -PLAYER_BODY_PIVOT_HEIGHT, 0];

  const HAND_FOV = 70;
  const CAMERA_NEAR_CLIP = 0.01;
  const CAMERA_LOOK_DISTANCE = BLOCK_SIZE;
  const BEDROCK_EULER_ORDER = "ZYX";
  const MESSAGE_DURATION_MS = 3000;

  const NO_OFFSET = [0, 0, 0];
  const NO_ROTATION = [0, 0, 0];
  const UNIT_SCALE = new THREE.Vector3(1, 1, 1);

  const PLAYER_BONES = [
    { name: "root", parent: null, position: NO_OFFSET },
    { name: "waist", parent: "root", position: [0, 12, 0] },
    { name: "body", parent: "waist", position: [0, 12, 0] },
    {
      name: "head",
      parent: "body",
      position: NO_OFFSET,
      rotation: [0, -180, 0],
    },
    { name: "hat", parent: "head", position: NO_OFFSET },
    {
      name: "rightarm",
      parent: "body",
      position: [-8.5, -12, 12],
      rotation: [-95, 45, 115],
    },
    { name: "rightitem", parent: "rightarm", position: [1, -7, 0] },
    { name: "rightsleeve", parent: "rightarm", position: NO_OFFSET },
    { name: "leftarm", parent: "body", position: [-5, -2, 0] },
    { name: "leftitem", parent: "leftarm", position: [-1, -7, 0] },
    { name: "leftsleeve", parent: "leftarm", position: NO_OFFSET },
    { name: "rightleg", parent: "root", position: [1.9, 12, 0] },
    { name: "leftleg", parent: "root", position: [-1.9, 12, 0] },
    { name: "rightpants", parent: "rightleg", position: NO_OFFSET },
    { name: "leftpants", parent: "leftleg", position: NO_OFFSET },
    { name: "cape", parent: "body", position: [0, 0, 3] },
  ];

  const FIRST_PERSON_MOLANG = {
    "context.item_slot": "main_hand",
    "query.item_slot_to_bone_name": (slot) =>
      slot === "off_hand" ? "leftItem" : "rightItem",
  };

  const SLOT_BINDING =
    /^(q|query)\.item_slot_to_bone_name\(\s*(c|context)\.item_slot\s*\)$/i;
  const LITERAL_BINDING = /^['"](?<bone>[a-z_]\w*)['"]$/i;

  const toRadians = THREE.MathUtils.degToRad;

  function localBoneMatrix({ position, rotation = NO_ROTATION }) {
    const euler = new THREE.Euler(
      ...rotation.map(toRadians),
      BEDROCK_EULER_ORDER,
    );
    const orientation = new THREE.Quaternion().setFromEuler(euler);
    return new THREE.Matrix4().compose(
      new THREE.Vector3(...position),
      orientation,
      UNIT_SCALE,
    );
  }

  const playerBoneMatrices = PLAYER_BONES.reduce((matrices, bone) => {
    const matrix = localBoneMatrix(bone);
    if (bone.parent) matrix.premultiply(matrices.get(bone.parent));
    return matrices.set(bone.name, matrix);
  }, new Map());

  const subscriptions = [];
  let modeSelect = null;
  let nativeOnChange = null;
  let originalCompile = null;
  let activeView = null;

  function subscribe(event, callback) {
    Blockbench.on(event, callback);
    subscriptions.push({ event, callback });
  }

  function shouldBeActive() {
    return Boolean(
      Project?.fpwAccurate &&
      Format.id === "bedrock" &&
      Modes.animate &&
      Project.bedrock_animation_mode === NATIVE_FIRST_PERSON &&
      !Project.multi_file_ruleset,
    );
  }

  function syncView() {
    if (activeView && activeView.project !== Project) deactivate();

    const active = shouldBeActive();
    if (active && !activeView) activate();
    if (!active && activeView) deactivate();
  }

  function activate() {
    const preview = Preview.selected;
    if (!preview) return;

    const { enableRotate, enablePan, enableZoom } = preview.controls;
    activeView = {
      project: Project,
      preview,
      savedControls: { enableRotate, enablePan, enableZoom },
      attachments: new Map(),
      savedMolang: overrideMolang(FIRST_PERSON_MOLANG),
    };
    lockCamera();
    Animator.preview();
  }

  function deactivate() {
    const view = activeView;
    activeView = null;

    view.attachments.forEach(detach);
    restoreMolang(view.savedMolang);
    Object.assign(view.preview.controls, view.savedControls);
    view.preview.controls.update();

    const leftFirstPerson =
      Project !== view.project ||
      !Modes.animate ||
      Project.bedrock_animation_mode !== NATIVE_FIRST_PERSON;
    if (leftFirstPerson)
      view.preview.loadAnglePreset(view.preview.default_angle);

    view.project.model_3d.scale.copy(UNIT_SCALE);
    view.project.model_3d.updateMatrixWorld(true);
    if (Project === view.project && Modes.animate) Animator.preview();
    if (Project) Transformer.updateSelection();
  }

  function overrideMolang(values) {
    const globals = Animator.MolangParser.global_variables;
    const saved = Object.keys(values).map((key) => ({
      key,
      existed: key in globals,
      value: globals[key],
    }));
    Object.assign(globals, values);
    return saved;
  }

  function restoreMolang(saved) {
    const globals = Animator.MolangParser.global_variables;
    const restorable = saved.filter(({ existed }) => existed);
    const added = saved.filter(({ existed }) => !existed);

    Object.assign(
      globals,
      Object.fromEntries(restorable.map(({ key, value }) => [key, value])),
    );
    added.forEach(({ key }) => delete globals[key]);
  }

  function lockCamera() {
    const { preview } = activeView;
    const { camPers: camera, controls } = preview;

    if (preview.isOrtho) preview.setProjectionMode(false);
    preview.camera.position.set(0, EYE_HEIGHT, 0);
    controls.target.set(0, EYE_HEIGHT, CAMERA_LOOK_DISTANCE);

    const { width, height } = preview.canvas.getBoundingClientRect();
    Object.assign(camera, { fov: HAND_FOV, near: CAMERA_NEAR_CLIP, zoom: 1 });
    if (width > 0 && height > 0) camera.aspect = width / height;
    camera.updateProjectionMatrix();

    Object.assign(controls, {
      enableRotate: false,
      enablePan: false,
      enableZoom: false,
    });
    controls.update();
  }

  function rootGroups() {
    return Group.all.filter(
      (group) => group.parent === "root" || group.parent === undefined,
    );
  }

  function boundPlayerBone(group) {
    const binding = group.bedrock_binding?.trim();
    if (!binding) return null;
    if (SLOT_BINDING.test(binding)) return "rightitem";
    return binding.match(LITERAL_BINDING)?.groups.bone.toLowerCase() ?? null;
  }

  function resolvePlacement(group) {
    const boundBone = boundPlayerBone(group);
    if (boundBone) {
      return {
        boneMatrix: playerBoneMatrices.get(boundBone),
        offset: BOUND_ROOT_OFFSET,
        replacesBone: false,
      };
    }

    const ownName = group.name.toLowerCase();
    if (!group.bedrock_binding && playerBoneMatrices.has(ownName)) {
      return {
        boneMatrix: playerBoneMatrices.get(ownName),
        offset: group.origin.map((n) => -n),
        replacesBone: true,
      };
    }
    return null;
  }

  function snapshot(object) {
    return {
      position: object.position.clone(),
      quaternion: object.quaternion.clone(),
      scale: object.scale.clone(),
    };
  }

  function applySnapshot(object, { position, quaternion, scale }) {
    object.position.copy(position);
    object.quaternion.copy(quaternion);
    object.scale.copy(scale);
    object.updateMatrixWorld(true);
  }

  function detach({ mesh, anchor, originalParent, pose }) {
    if (mesh.parent === anchor) originalParent.add(mesh);
    if (pose) applySnapshot(mesh, pose);
    anchor.removeFromParent();
  }

  function getAttachment(group) {
    if (!activeView.attachments.has(group)) {
      const anchor = new THREE.Group();
      anchor.name = `fpw_anchor_${group.name}`;
      anchor.matrixAutoUpdate = false;
      activeView.attachments.set(group, {
        mesh: group.mesh,
        anchor,
        originalParent: group.mesh.parent,
      });
    }
    return activeView.attachments.get(group);
  }

  function attachToPlayer(model, { group, placement }) {
    const attachment = getAttachment(group);
    const { mesh, anchor } = attachment;

    anchor.matrix
      .copy(placement.boneMatrix)
      .multiply(new THREE.Matrix4().makeTranslation(...placement.offset));
    model.add(anchor);
    anchor.add(mesh);
    attachment.pose = snapshot(mesh);

    if (placement.replacesBone) {
      const [x, y, z] = group.rotation.map(toRadians);
      mesh.rotation.set(
        mesh.rotation.x - x,
        mesh.rotation.y - y,
        mesh.rotation.z - z,
      );
    }
    mesh.updateMatrix();
  }

  function placeOnPlayer() {
    syncView();
    if (!activeView) return;

    const model = Project.model_3d;
    model.position.set(0, PLAYER_SCALE * ROOT_LIFT, 0);
    model.quaternion.identity();
    model.scale.setScalar(PLAYER_SCALE);

    const placements = rootGroups()
      .filter((group) => group.mesh)
      .map((group) => ({ group, placement: resolvePlacement(group) }))
      .filter(({ placement }) => placement?.boneMatrix);
    placements.forEach((item) => attachToPlayer(model, item));

    const placedGroups = new Set(placements.map(({ group }) => group));
    [...activeView.attachments]
      .filter(([group]) => !placedGroups.has(group))
      .forEach(([group, attachment]) => {
        detach(attachment);
        activeView.attachments.delete(group);
      });

    model.updateMatrixWorld(true);
    Transformer.updateSelection();
  }

  function compileWithoutPreviewPlacement(...args) {
    if (activeView?.project !== Project)
      return originalCompile.apply(this, args);

    const model = Project.model_3d;
    const modelPose = snapshot(model);
    const attachments = [...activeView.attachments.values()].map(
      (attachment) => ({
        attachment,
        anchorMatrix: attachment.anchor.matrix.clone(),
        meshPose: snapshot(attachment.mesh),
      }),
    );

    try {
      attachments.forEach(({ attachment }) => {
        attachment.anchor.matrix.identity();
        if (attachment.pose) applySnapshot(attachment.mesh, attachment.pose);
      });
      model.position.set(0, 0, 0);
      model.quaternion.identity();
      model.scale.copy(UNIT_SCALE);
      model.updateMatrixWorld(true);
      return originalCompile.apply(this, args);
    } finally {
      attachments.forEach(({ attachment, anchorMatrix, meshPose }) => {
        attachment.anchor.matrix.copy(anchorMatrix);
        applySnapshot(attachment.mesh, meshPose);
      });
      applySnapshot(model, modelPose);
    }
  }

  function selectAccurateMode(select, args) {
    if (Project.multi_file_ruleset) {
      Blockbench.showQuickMessage(
        "Not available for linked player-rig projects.",
        MESSAGE_DURATION_MS,
      );
      select.set(Project.bedrock_animation_mode || "entity");
      return;
    }
    if (Project.bedrock_animation_mode !== NATIVE_FIRST_PERSON) {
      select.value = NATIVE_FIRST_PERSON;
      nativeOnChange.apply(select, args);
    }
    Project.fpwAccurate = true;
    select.set(ACCURATE_MODE);
    syncView();
  }

  function selectOtherMode(select, args) {
    const leavingAccurate = Boolean(Project.fpwAccurate);
    Project.fpwAccurate = false;
    if (leavingAccurate && select.value === NATIVE_FIRST_PERSON)
      Project.bedrock_animation_mode = null;
    nativeOnChange.apply(select, args);
    syncView();
  }

  function handleModeChange(...args) {
    if (this.value === ACCURATE_MODE) selectAccurateMode(this, args);
    else selectOtherMode(this, args);
  }

  function showProjectMode() {
    if (
      Project?.fpwAccurate &&
      Project.bedrock_animation_mode === NATIVE_FIRST_PERSON
    ) {
      modeSelect.set(ACCURATE_MODE);
    }
    syncView();
  }

  function addDropdownOption() {
    modeSelect = BarItems.bedrock_animation_mode;
    modeSelect.options[ACCURATE_MODE] = { name: ACCURATE_MODE_LABEL };
    const nativeIndex = modeSelect.values.indexOf(NATIVE_FIRST_PERSON);
    modeSelect.values.splice(nativeIndex + 1, 0, ACCURATE_MODE);
    nativeOnChange = modeSelect.onChange;
    modeSelect.onChange = handleModeChange;
  }

  function removeDropdownOption() {
    const wasSelected = modeSelect.value === ACCURATE_MODE;
    modeSelect.onChange = nativeOnChange;
    delete modeSelect.options[ACCURATE_MODE];
    modeSelect.values = modeSelect.values.filter(
      (value) => value !== ACCURATE_MODE,
    );
    if (wasSelected) modeSelect.set(NATIVE_FIRST_PERSON);
    ModelProject.all.forEach((project) => delete project.fpwAccurate);
  }

  Plugin.register(PLUGIN_ID, {
    ...PLUGIN_INFO,
    onload() {
      addDropdownOption();
      originalCompile = Codecs.bedrock.compile;
      Codecs.bedrock.compile = compileWithoutPreviewPlacement;

      subscribe("display_animation_frame", placeOnPlayer);
      subscribe("render_frame", () => {
        syncView();
        if (activeView) lockCamera();
      });
      subscribe("select_project", () => setTimeout(showProjectMode));
      subscribe("unselect_project", () => {
        if (activeView) deactivate();
      });
      subscribe("select_mode", () => setTimeout(syncView));
    },
    onunload() {
      if (activeView) deactivate();
      subscriptions
        .splice(0)
        .forEach(({ event, callback }) =>
          Blockbench.removeListener(event, callback),
        );
      Codecs.bedrock.compile = originalCompile;
      removeDropdownOption();
    },
  });
})();
