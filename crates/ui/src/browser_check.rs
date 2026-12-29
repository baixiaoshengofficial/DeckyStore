//! Run in a blank Chromium document. Nothing in this module ships in the plugin.
use super::*;
use library::{COMMUNITY, OFFICIAL};

#[wasm_bindgen]
pub fn check_panel() -> Result<()> {
    let doc = window().document().ok_or("document missing")?;
    let frame = doc.create_element("iframe")?;
    frame.set_attribute("width", "310")?;
    frame.set_attribute("height", "700")?;
    doc.body().ok_or("body missing")?.append_child(&frame)?;
    let result = exercise(&frame);
    APP.with_borrow_mut(|state| *state = None);
    frame.remove();
    result
}
fn exercise(frame: &Element) -> Result<()> {
    let foreign = get(frame, "contentDocument")?;
    let root = navigation::dom(get(&foreign, "body")?).ok_or("foreign element rejected")?;
    let games = (0..60)
        .map(|id| Game {
            game_id: id.to_string(),
            title: format!("Game Number {id}"),
            platform: "pc".into(),
            ..Game::default()
        })
        .collect();
    let mut writer = flate2::write::GzEncoder::new(vec![], flate2::Compression::fast());
    bincode::serialize_into(
        &mut writer,
        &[Shelf::new(OFFICIAL, games), Shelf::new(COMMUNITY, vec![])],
    )
    .unwrap();
    mount(root.clone(), &writer.finish().unwrap())?;
    if root.query_selector_all("article")?.length() != PAGE as u32 {
        return Err("first page missing".into());
    }
    element(&root, ".more")
        .unchecked_ref::<web_sys::HtmlElement>()
        .click();
    if root.query_selector_all("article")?.length() != 2 * PAGE as u32 {
        return Err("click ignored".into());
    }
    // Start at search, go to the source selector and activate the official tab.
    for button in [0, 10, 12, 1] {
        if !navigation::handle(button) {
            return Err("button ignored".into());
        }
    }
    if !APP.with_borrow(|a| a.as_ref().unwrap().source == 1) {
        return Err("wrong tab".into());
    }
    let query = element(&root, ".query").unchecked_into::<HtmlInputElement>();
    query.set_value("Game Number 59");
    let event = call(&foreign, "createEvent", &["Event".into()])?;
    call(
        &event,
        "initEvent",
        &["input".into(), true.into(), false.into()],
    )?;
    query.dispatch_event(event.unchecked_ref())?;
    if root.query_selector_all("article")?.length() != 1 {
        return Err("search ignored".into());
    }
    let next = call(&foreign, "createElement", &["div".into()])?.unchecked_into::<Element>();
    root.append_child(&next)?;
    mount(next.clone(), &[])?;
    if next.query_selector_all("article")?.length() != 1 || !next.contains(Some(&query)) {
        return Err("lost state on reopen".into());
    }
    Ok(())
}
