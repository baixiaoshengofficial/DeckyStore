//! Steam's quick access panel can own a document from another JS realm.
use super::*;
use web_sys::HtmlElement;

pub fn dom(value: JsValue) -> Option<Element> {
    // instanceof Element rejects elements created in a different window.
    (get(&value, "nodeType").ok()?.as_f64() == Some(1.0)).then(|| value.unchecked_into())
}
fn active_root() -> Option<Element> {
    APP.with_borrow(|a| {
        a.as_ref()
            .map(|app| app.root.clone())
            .filter(|r| r.is_connected())
    })
}
fn controls(root: &Element) -> Vec<HtmlElement> {
    let Ok(nodes) = root.query_selector_all("input,button:not(:disabled),a[href],select,summary")
    else {
        return vec![];
    };
    (0..nodes.length())
        .filter_map(|i| nodes.item(i))
        .map(|n| n.unchecked_into::<HtmlElement>())
        .filter(|el| el.offset_height() > 0)
        .collect()
}
fn mark(root: &Element, next: &HtmlElement) {
    if let Ok(Some(old)) = root.query_selector("[data-pad]") {
        let _ = old.remove_attribute("data-pad");
    }
    let _ = next.set_attribute("data-pad", "");
    let options = Object::new();
    let _ = set(&options, "block", &"nearest".into());
    let _ = call(next, "scrollIntoView", &[options.into()]);
}
fn keyboard(input: &HtmlElement) {
    let _ = input.focus();
    if let Ok(client) = get(&window(), "SteamClient") {
        for name in ["Input", "System"] {
            if get(&client, name)
                .and_then(|api| call(&api, "ShowVirtualKeyboard", &[]))
                .is_ok()
            {
                return;
            }
        }
    }
}
pub(super) fn handle(button: u32) -> bool {
    let Some(root) = active_root() else {
        return false;
    };
    let targets = controls(&root);
    if targets.is_empty() {
        return false;
    }
    let current = targets.iter().position(|el| el.has_attribute("data-pad"));
    if button == 0 && current.is_some() {
        return true;
    }
    let i = current.unwrap_or(0);
    let el = &targets[i];
    match button {
        0 => mark(&root, el),
        3 => {
            mark(&root, &targets[0]);
            keyboard(&targets[0]);
        }
        1 if el.tag_name() == "INPUT" => keyboard(el),
        1 if el.tag_name() == "SELECT" => {
            let select = el.unchecked_ref::<HtmlSelectElement>();
            let len = select.length() as i32;
            if len > 0 {
                select.set_selected_index((select.selected_index() + 1) % len);
                with(|app| app.search());
            }
        }
        1 => {
            // Release the application borrow before dispatching synchronous DOM events.
            el.click();
            if !el.is_connected() {
                let updated = controls(&root);
                if let Some(next) = updated.get(i).or_else(|| updated.last()) {
                    mark(&root, next)
                }
            }
        }
        9..=12 => {
            let forward = matches!(button, 10 | 12);
            let mut j = if forward { i + 1 } else { i.saturating_sub(1) };
            // Up/down move by visual row. Left/right reach every control on a row.
            if matches!(button, 9 | 10) {
                let y = el.offset_top();
                while j > 0 && j + 1 < targets.len() && targets[j].offset_top().abs_diff(y) < 6 {
                    if forward {
                        j += 1
                    } else {
                        j -= 1
                    }
                }
            }
            if let Some(next) = targets.get(j) {
                if el.tag_name() == "INPUT" {
                    let _ = el.blur();
                }
                mark(&root, next);
            }
        }
        _ => return false,
    }
    true
}
pub fn wrapper(react: &JsValue, content: JsValue) -> Result<JsValue> {
    let Ok(focusable) = get(&window(), "DFL").and_then(|ui| get(&ui, "Focusable")) else {
        return Ok(content);
    };
    if focusable.is_null() || focusable.is_undefined() {
        return Ok(content);
    }
    let props = Object::new();
    set(&props, "focusable", &true.into())?;
    set(&props, "preferredFocus", &true.into())?;
    set(&props, "noFocusRing", &true.into())?;
    set(&props, "onOKActionDescription", &"选择".into())?;
    set(&props, "onSecondaryActionDescription", &"搜索".into())?;
    for (name, key) in [
        ("onGamepadFocus", 0),
        ("onOKButton", 1),
        ("onSecondaryButton", 3),
        ("onGamepadDirection", 9),
    ] {
        let handler = Closure::<dyn FnMut(JsValue)>::new(move |event: JsValue| {
            let code = if key == 9 {
                get(&event, "detail")
                    .and_then(|d| get(&d, "button"))
                    .ok()
                    .and_then(|n| n.as_f64())
                    .unwrap_or(99.) as u32
            } else {
                key
            };
            if handle(code) && key != 0 {
                let _ = call(&event, "preventDefault", &[]);
                let _ = call(&event, "stopPropagation", &[]);
            }
        })
        .into_js_value();
        set(&props, name, &handler)?;
    }
    call(react, "createElement", &[focusable, props.into(), content])
}

pub fn bind(root: &Element) -> Result<()> {
    let key = Closure::<dyn FnMut(KeyboardEvent)>::new(|event: KeyboardEvent| {
        let Some(el) = event.target().and_then(|t| dom(t.into())) else {
            return;
        };
        if el.tag_name() == "SELECT" {
            return;
        }
        let code = match event.key().as_str() {
            "ArrowUp" => 9,
            "ArrowDown" => 10,
            "ArrowLeft" if el.tag_name() != "INPUT" => 11,
            "ArrowRight" if el.tag_name() != "INPUT" => 12,
            "Enter" if el.tag_name() == "INPUT" => 10,
            " " if el.tag_name() == "INPUT" => return,
            "Enter" | " " => 1,
            _ => return,
        };
        if let Some(root) = active_root() {
            if root.query_selector("[data-pad]").ok().flatten().is_none() {
                mark(&root, el.unchecked_ref());
            }
            if handle(code) {
                event.prevent_default();
                event.stop_propagation()
            }
        }
    })
    .into_js_value();
    root.add_event_listener_with_callback("keydown", key.unchecked_ref())?;
    let focus = Closure::<dyn FnMut(Event)>::new(|event: Event| {
        if let (Some(root), Some(el)) = (active_root(), event.target().and_then(|t| dom(t.into())))
        {
            if el.matches("input,button,a,select,summary").unwrap_or(false) {
                mark(&root, el.unchecked_ref());
            }
        }
    })
    .into_js_value();
    root.add_event_listener_with_callback("focusin", focus.unchecked_ref())
}
