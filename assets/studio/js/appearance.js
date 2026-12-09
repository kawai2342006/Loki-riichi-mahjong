// A static catalog lets GitHub Pages load images by filename without a server.
const StudioAppearance = (() => {
  const root = "./assets/studio/custom/";
  const storageKey = "riichi-studio-appearance-v1";
  const seats = ["self", "lower", "opposite", "upper"];
  const categories = [
    { id:"avatars", label:"角色頭像", files:seats },
    { id:"tsumo-banners", label:"自摸橫幅", files:seats },
    { id:"table-cloths", label:"桌布", files:["cloth"] },
    { id:"tile-backs", label:"牌背", files:["back"] },
    { id:"wind-dials", label:"風盤", files:["dial"] }
  ];
  const validId = id => typeof id === "string" && /^[a-z0-9][a-z0-9_-]{0,39}$/.test(id);
  function selection(value) {
    const choices = Object.fromEntries(categories.map(({id}) => [id,validId(value?.[id]) ? value[id] : "default"]));
    choices.models = value?.models === "live-scoreboard" ? "live-scoreboard" : "default";
    return choices;
  }

  let picked;
  try { picked = selection(JSON.parse(localStorage.getItem(storageKey))); }
  catch { picked = selection(null); }
  let active = {};
  let revision = 0;
  let pendingCatalog;
  let scoreboardModels;

  function loadScoreboard() {
    if (!scoreboardModels) {
      scoreboardModels = MoonVisuals.loadLiveScoreboard().catch(() => {
        scoreboardModels = null;
        return null;
      });
    }
    return scoreboardModels;
  }

  function catalog() {
    if (!pendingCatalog) {
      pendingCatalog = fetch(root+"catalog.json",{cache:"no-cache"})
        .then(response => response.ok ? response.json() : {})
        .catch(() => ({}));
    }
    return pendingCatalog;
  }

  function loadImage(src) {
    return new Promise(resolve => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = src;
    });
  }

  async function findImage(stem) {
    for (const extension of ["webp","png","jpg","jpeg"]) {
      const image = await loadImage(stem+"."+extension);
      if (image) return image;
    }
    return null;
  }

  async function apply(next, persist = true) {
    const request = ++revision;
    const choices = selection(next);
    const images = Promise.all(categories.map(async ({id,files}) => {
      if (choices[id] === "default") return [id,[]];
      const images = await Promise.all(files.map(file => findImage(root+id+"/"+choices[id]+"/"+file)));
      return [id,images];
    }));
    const [entries,models] = await Promise.all([images,choices.models === "live-scoreboard" ? loadScoreboard() : null]);
    if (request !== revision) return null;

    picked = choices;
    active = Object.fromEntries(entries);
    active.models = models;
    const missing = entries.reduce((count,[,images]) => count + images.filter(image => !image).length,0);
    let saved = true;
    if (persist) {
      try { localStorage.setItem(storageKey,JSON.stringify(picked)); }
      catch { saved = false; }
    }
    return {missing,saved,modelMissing:choices.models === "live-scoreboard" && !models};
  }

  function formMarkup() {
    return '<form id="appearance-form" class="appearance-form">'+
      '<div class="appearance-options"><label><span>3D 模型組</span><select name="models">'+
      '<option value="default">原版</option><option value="live-scoreboard">直播記分板 · 經典</option></select></label>'+
      categories.map(({id,label}) =>
        '<label><span>'+label+'</span><select name="'+id+'"></select></label>').join("")+'</div>'+
      '<p class="appearance-path">模型組會更換牌桌、風盤外殼、牌身及立直棒。自訂圖片放入 <code>assets/studio/custom/</code>。</p>'+
      '<p id="appearance-status" class="appearance-status" role="status"></p>'+
      '<div class="appearance-submit"><button type="submit" class="btn primary">套用外觀</button></div></form>';
  }

  function populate(form) {
    form.elements.namedItem("models").value = picked.models;
    const setOptions = (custom, initial) => {
      for (const {id} of categories) {
        const select = form.elements.namedItem(id);
        const selected = initial ? picked[id] : select.value;
        const options = new Map([["default","原版"],["custom","自訂"]]);
        for (const [key,label] of Object.entries(custom?.[id] ?? {})) {
          if (validId(key) && key !== "default" && typeof label === "string" && label.trim()) {
            options.set(key,label.trim().slice(0,48));
          }
        }
        if (!options.has(selected)) options.set(selected,selected);
        select.replaceChildren(...Array.from(options,([value,label]) => new Option(label,value)));
        select.value = selected;
      }
    };
    setOptions({},true);
    catalog().then(data => {
      if (form.isConnected) setOptions(data,false);
    });
  }

  function restore() {
    return Object.values(picked).some(id => id !== "default") ? apply(picked,false) : Promise.resolve(null);
  }

  return {apply,restore,formMarkup,populate,images:() => active};
})();
