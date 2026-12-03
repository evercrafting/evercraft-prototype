"use strict";

const storageKey = "evercraft:pages-social-preview:v1";
const names = { a: "Demo A · Rowan", b: "Demo B · Sage" };
const initial = { active: "a", friendship: "none", pod: null };
const friendsPanel = document.querySelector("#friends");
const podsPanel = document.querySelector("#pods");
const status = document.querySelector("#social-status");
let demo = initial;

try {
  demo = JSON.parse(localStorage.getItem(storageKey)) || initial;
} catch {
  status.textContent = "Previous demo activity couldn’t be read.";
}

function save(next, message) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    status.textContent = "This browser couldn’t save the demo. Check that site storage is enabled.";
    return;
  }

  demo = next;
  render();
  status.textContent = message;
}

function add(parent, tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  parent.append(node);
  return node;
}

function button(parent, label, action, primary = false) {
  const node = add(parent, "button", label);
  node.type = "button";
  if (primary) node.className = "primary";
  node.addEventListener("click", action);
}

function renderFriends(peer) {
  friendsPanel.replaceChildren();
  const title = demo.friendship === "friends" ? "Friends list"
    : demo.friendship === peer ? "Incoming requests"
    : demo.friendship === demo.active ? "Sent requests" : "Find friends";
  add(friendsPanel, "h2", title).id = "friends-title";
  add(friendsPanel, "h3", names[peer]);

  const change = (friendship, message) => save({ ...demo, friendship, requestAt: friendship === "a" || friendship === "b" ? Date.now() : null }, message);
  if (demo.friendship === "none") {
    button(friendsPanel, "Send friend request", () => change(demo.active, "Friend request sent."), true);
  } else if (demo.friendship === demo.active) {
    add(friendsPanel, "p", "Friend request pending");
  } else if (demo.friendship === peer) {
    add(friendsPanel, "p", "Incoming friend request");
    const actions = add(friendsPanel, "div", "");
    actions.className = "actions";
    button(actions, "Accept request", () => change("friends", "Friend request accepted."), true);
    button(actions, "Decline request", () => change("none", "Friend request declined."));
  } else {
    add(friendsPanel, "p", "You’re friends.");
    button(friendsPanel, "Remove friend", () => change("none", "Friend removed."));
  }
}

function renderPods(peer) {
  podsPanel.replaceChildren();
  add(podsPanel, "h2", "Your Pods").id = "pods-title";
  const { pod, active } = demo;
  if (!pod) {
    const form = add(podsPanel, "form", "");
    add(form, "label", "Pod name").htmlFor = "pod-name";
    const input = add(form, "input", "");
    input.id = "pod-name";
    input.value = "Friday Commander";
    input.maxLength = 60;
    input.required = true;
    add(form, "button", "Create Pod").className = "primary";
    form.addEventListener("submit", event => {
      event.preventDefault();
      const name = input.value.trim();
      if (name) save({ ...demo, pod: { name, owner: active, guest: "none" } }, "Pod created.");
    });
    return;
  }

  const owner = pod.owner === active;
  if (!owner && pod.guest === "none") {
    add(podsPanel, "p", "No Pod memberships or invitations.");
    return;
  }
  add(podsPanel, "h3", pod.name);
  const roster = add(podsPanel, "ul", "");
  add(roster, "li", names[pod.owner] + " · Owner");
  if (pod.guest === "joined") add(roster, "li", names[owner ? peer : active] + " · Member");
  const change = (guest, message) => save({ ...demo, pod: { ...pod, guest } }, message);

  if (owner && pod.guest === "none") {
    button(podsPanel, "Invite " + names[peer], () => change("invited", "Pod invite sent."), true);
  } else if (owner && pod.guest === "invited") {
    add(podsPanel, "p", "Invitation pending for " + names[peer]);
    button(podsPanel, "Cancel Pod invitation", () => change("none", "Pod invitation canceled."));
  } else if (owner) {
    button(podsPanel, "Remove Pod member", () => change("none", "Pod member removed."));
  } else if (!owner && pod.guest === "invited") {
    button(podsPanel, "Join Pod", () => change("joined", "Joined the Pod."), true);
  } else if (!owner) {
    button(podsPanel, "Leave Pod", () => change("none", "Left the Pod."));
  }
}

function render() {
  const view = new URLSearchParams(location.search).get("view");
  const pods = view === "pods" || (!view && location.hash === "#pods");
  const title = pods ? "Pods" : "Friends";
  document.title = title + " · Evercraft";
  document.querySelector("#social-title").textContent = title;
  document.querySelector("#social-description").textContent = pods
    ? "Manage your playgroup, invite players, and see who’s in your Pod."
    : "Find a demo profile and manage your friends and requests.";
  const peer = demo.active === "a" ? "b" : "a";
  friendsPanel.hidden = pods;
  podsPanel.hidden = !pods;
  for (const link of document.querySelectorAll("nav a")) {
    if (new URL(link.href).searchParams.get("view") === (pods ? "pods" : "friends")) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  for (const profile of document.querySelectorAll("[data-profile]")) {
    profile.setAttribute("aria-pressed", String(profile.dataset.profile === demo.active));
  }
  if (pods) renderPods(peer);
  else renderFriends(peer);
}

for (const profile of document.querySelectorAll("[data-profile]")) {
  profile.addEventListener("click", () => {
    const active = profile.dataset.profile;
    save({ ...demo, active }, "Switched to " + names[active] + ".");
  });
}
window.addEventListener("hashchange", render);
render();
