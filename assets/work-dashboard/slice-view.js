export function mountSliceView(root, snapshot) {
  const { plans, slices, graph, problems } = snapshot;
  const byRef = new Map(slices.map((slice) => [slice.ref, slice]));
  const planNames = new Map(plans.map(({ name, title }) => [name, title]));
  const states = new Map([
    ["proposed", "Proposed"], ["authorized", "Authorized"], ["in progress", "In progress"],
    ["merged", "Merged"], ["not kept", "Not kept"], ["superseded", "Superseded"],
  ]);
  const byState = new Map([...states.keys()].map((state) => [state, []]));
  const dependents = new Map(slices.map(({ ref }) => [ref, []]));
  const cycleByRef = new Map(graph.cycles.flatMap((cycle) => cycle.map((ref) => [ref, cycle])));
  for (const slice of slices) byState.get(slice.state).push(slice);
  for (const edge of graph.edges) dependents.get(edge.from).push(edge);

  root.classList.add("upshot-slices");
  const counts = make("p", { class: "dim" });
  const title = make("div");
  title.append(make("h2", {}, "Slices"), counts);
  const modes = make("div", { class: "controls views", role: "group", "aria-label": "Slice view" });
  const header = make("header", { class: "header" });
  header.append(title, modes);
  const notices = make("div");
  const content = make("div");
  const inspector = make("section", { class: "panel inspect", "aria-label": "Selected slice details" });
  root.replaceChildren(header, notices, content);
  let view = "List";
  let filter = "all";
  let selected = byState.get("authorized").find((slice) => !slice.ready)?.ref ?? slices[0]?.ref;
  let buttons = new Map();
  let edgeNodes = [];

  function make(tag, attributes = {}, text) {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(text, attributes, action) {
    const node = make("button", { type: "button", ...attributes }, text);
    node.addEventListener("click", action);
    return node;
  }

  function readiness(slice) {
    if (slice.state !== "authorized") return "";
    return slice.ready ? "Ready to build" : "Blocked";
  }

  function focusDetails() {
    inspector.querySelector(".inspect-heading")?.focus();
  }

  function select(ref, jump = false) {
    if (!byRef.has(ref)) return false;
    if (selected !== ref) {
      selected = ref;
      showSelection();
    }
    if (jump) focusDetails();
    return true;
  }

  function sliceButton(slice, style, detailed = true) {
    const node = button(undefined, { class: style, "data-ref": slice.ref, "data-state": slice.state, title: slice.title }, () => select(slice.ref, matchMedia("(max-width: 740px)").matches));
    const label = make("span");
    label.append(make("span", { class: "label" }, slice.ref), make("strong", {}, slice.title));
    node.append(label);
    if (style === "row" || !detailed) node.append(make("span", { class: "state" }, states.get(slice.state)));
    if (detailed && readiness(slice)) {
      node.append(make("span", { class: "meta " + (slice.ready ? "ready" : "waiting") }, readiness(slice)));
    }
    buttons.set(slice.ref, node);
    return node;
  }

  function listView() {
    const panel = make("div", { class: "panel" });
    const filters = make("div", { class: "controls filters", role: "group", "aria-label": "Filter by status" });
    const groups = make("div");
    function showGroups() {
      groups.replaceChildren();
      buttons.clear();
      for (const control of filters.children) control.setAttribute("aria-pressed", control.dataset.filter === filter);
      const matching = filter === "all" ? slices : byState.get(filter);
      const grouped = new Map(plans.map(({ name }) => [name, []]));
      for (const slice of matching) grouped.get(slice.plan).push(slice);
      for (const { name, title } of plans) {
        const listed = grouped.get(name);
        if (!listed.length) continue;
        const group = make("section", { class: "plan" });
        group.append(make("h3", {}, title));
        for (const slice of listed) group.append(sliceButton(slice, "row"));
        groups.append(group);
      }
      if (!matching.length) groups.append(make("p", { class: "dim", role: "status" }, "No slices match this status."));
      showSelection();
    }
    for (const [key, label] of [["all", "All"], ...states]) {
      const count = key === "all" ? slices.length : byState.get(key).length;
      if (count === 0) continue;
      filters.append(button(label + " " + count, { "data-filter": key }, () => {
        filter = key;
        showGroups();
      }));
    }
    panel.append(filters, groups);
    showGroups();
    return panel;
  }

  function boardView() {
    const board = make("div", { class: "board" });
    for (const [state, label] of states) {
      const laneSlices = byState.get(state);
      if (!laneSlices.length && (state === "not kept" || state === "superseded")) continue;
      const lane = make("section", { class: "lane", "data-state": state });
      const title = make("h3", {}, label);
      title.append(make("span", { class: "dim" }, laneSlices.length));
      lane.append(title);
      for (const slice of laneSlices) lane.append(sliceButton(slice, "tile"));
      board.append(lane);
    }
    return board;
  }

  function svgShape(tag, attributes) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
    return node;
  }

  function drawEdges(image, positions, width, height) {
    for (const edge of graph.edges) {
      const source = positions.get(edge.from);
      const target = positions.get(edge.to);
      const start = source.x + width;
      const y = source.y + height / 2;
      const end = target.x > source.x ? target.x : target.x + width;
      const targetY = target.y + height / 2;
      const ahead = target.x > source.x;
      const bend = ahead ? (start + end) / 2 : start + 30;
      const endY = edge.from === edge.to ? targetY + 20 : targetY;
      const tip = ahead ? end - 8 : end + 8;
      const group = svgShape("g", { class: edge.resolved ? "edge" : "edge waiting" });
      group.append(
        svgShape("path", { d: "M" + start + " " + y + " C" + bend + " " + y + " " + bend + " " + endY + " " + tip + " " + endY }),
        svgShape("polygon", { points: end + "," + endY + " " + tip + "," + (endY - 5) + " " + tip + "," + (endY + 5) }),
      );
      image.append(group);
      edgeNodes.push([edge, group]);
    }
  }

  function graphView() {
    const panel = make("div", { class: "panel" });
    const legend = make("div", { class: "legend" });
    for (const [text, style] of [["Prerequisite merged", ""], ["Waiting for merge", "dash"]]) {
      const item = make("span");
      item.append(make("i", { class: style, "aria-hidden": "true" }), text);
      legend.append(item);
    }
    legend.append(make("span", {}, "Prerequisite → dependent"), button("Selected slice details", { class: "link-button" }, focusDetails));
    panel.append(legend);
    if (graph.columns.length) {
      const width = 184, height = 80, gapX = 64, gapY = 12;
      const viewport = make("div", { class: "viewport", tabindex: "0", role: "region", "aria-label": "Dependency graph" });
      const chart = make("div", { class: "graph" });
      const positions = new Map();
      const rows = Math.max(...graph.columns.map((column) => column.length));
      chart.style.gridTemplateColumns = "repeat(" + graph.columns.length + ", " + width + "px)";
      chart.style.gridAutoRows = height + "px";
      chart.style.gap = gapY + "px " + gapX + "px";
      chart.style.paddingRight = gapX / 2 + "px";
      const image = svgShape("svg", {
        width: graph.columns.length * (width + gapX) - gapX / 2,
        height: rows * (height + gapY) - gapY,
        "aria-hidden": "true",
      });
      chart.append(image);
      graph.columns.forEach((column, x) => column.forEach((ref, y) => {
        const tile = sliceButton(byRef.get(ref), "tile", false);
        positions.set(ref, { x: x * (width + gapX), y: y * (height + gapY) });
        tile.style.gridArea = (y + 1) + " / " + (x + 1);
        tile.style.height = height + "px";
        chart.append(tile);
      }));
      drawEdges(image, positions, width, height);
      viewport.append(chart);
      panel.append(viewport);
    }
    if (graph.independent.length) {
      const grid = make("div", { class: "independent" });
      for (const ref of graph.independent) grid.append(sliceButton(byRef.get(ref), "tile", false));
      panel.append(make("h3", { class: "label graph-foot" }, "Independent slices"), grid);
    }
    return panel;
  }

  function addFact(facts, name, value) {
    const row = make("div");
    const detail = make("dd");
    detail.append(value);
    row.append(make("dt", {}, name), detail);
    facts.append(row);
  }

  function items(values, renderItem) {
    if (!values.length) return "None";
    const list = make("ul");
    for (const value of values) {
      const item = make("li");
      renderItem(item, value);
      list.append(item);
    }
    return list;
  }

  function refButton(ref) {
    const slice = byRef.get(ref);
    return button(ref + " · " + slice.title, { class: "link-button" }, () => select(ref, true));
  }

  function showSelection() {
    for (const [ref, node] of buttons) node.setAttribute("aria-pressed", ref === selected);
    for (const [edge, node] of edgeNodes) node.classList.toggle("related", edge.from === selected || edge.to === selected);
    const slice = byRef.get(selected);
    if (!slice) return;
    inspector.dataset.state = slice.state;
    inspector.replaceChildren(
      make("div", { class: "label" }, planNames.get(slice.plan) + " / " + slice.ref),
      make("h3", { class: "inspect-heading", tabindex: "-1" }, slice.title),
      make("span", { class: "state" }, states.get(slice.state)),
    );
    if (slice.summary) inspector.append(make("p", {}, slice.summary));
    const facts = make("dl", { class: "facts" });
    if (slice.authorizedOn) addFact(facts, "Authorized on", slice.authorizedOn);
    if (readiness(slice)) addFact(facts, "Readiness", make("span", { class: slice.ready ? "ready" : "waiting" }, readiness(slice)));
    if (slice.gates) addFact(facts, "Gates", slice.gates);
    if (slice.merge) addFact(facts, "Merge policy", slice.merge);
    addFact(facts, "Plan", slice.planUrl ? externalLink(slice.planUrl, "Open plan section") : slice.path + "#" + slice.anchor);
    if (slice.prs.length) {
      addFact(facts, "Delivered in", items(slice.prs, (item, { number, url }) => {
        item.append(url ? externalLink(url, "PR #" + number) : "PR #" + number);
      }));
    }
    if (cycleByRef.has(slice.ref)) {
      addFact(facts, "Dependency cycle", items(cycleByRef.get(slice.ref), (item, ref) => item.append(refButton(ref))));
    }
    addFact(facts, "Depends on", items(slice.dependsOn, (item, dependency) => {
      if (!dependency.target) {
        item.append(dependency.text, make("span", { class: "waiting" }, " · Unresolved reference"));
      } else {
        item.append(refButton(dependency.target), make("span", { class: dependency.resolved ? "ready" : "waiting" },
          dependency.resolved ? " · Merged" : " · Waiting for merge"));
      }
    }));
    addFact(facts, "Dependents", items(dependents.get(slice.ref), (item, { to }) => item.append(refButton(to))));
    inspector.append(facts);
  }

  function externalLink(value, label) {
    const url = URL.parse(value);
    if (!url || url.origin !== "https://github.com" || url.username || url.password) return label;
    return make("a", { href: url.href, target: "_blank", rel: "noopener noreferrer" }, label);
  }

  function render() {
    for (const control of modes.children) control.setAttribute("aria-pressed", control.textContent === view);
    buttons = new Map();
    edgeNodes = [];
    content.replaceChildren();
    if (!slices.length) {
      content.append(make("p", { class: "panel", role: "status" }, "No slices in this project."));
      return;
    }
    const page = make("div", { class: view === "List" ? "split" : "" });
    const surface = { List: listView, Board: boardView, Graph: graphView }[view]();
    inspector.classList.toggle("below", view !== "List");
    page.append(surface, inspector);
    content.append(page);
    showSelection();
  }

  const count = (number, word) => number + " " + word + (number === 1 ? "" : "s");
  const blocked = byState.get("authorized").filter((slice) => !slice.ready).length;
  counts.textContent = [
    count(plans.length, "plan"), count(slices.length, "slice"),
    byState.get("in progress").length + " in progress", blocked + " blocked",
  ].join(" · ");

  if (problems.length) {
    const notice = make("details", { class: "panel notice" });
    notice.append(make("summary", {}, count(problems.length, "plan issue")), items(problems, (item, problem) => item.append(problem)));
    notices.append(notice);
  }
  for (const mode of ["List", "Board", "Graph"]) {
    modes.append(button(mode, {}, () => {
      if (mode === view) return;
      view = mode;
      render();
    }));
  }
  render();
  return { select };
}
