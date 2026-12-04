// Browser bridge to Equim-chan's Mortal/libriichi encoder at
// 0cff2b52982be5b1163aa9a62fb01f03ce91e0d2.
// The observation, action masks, and mahjong tables below are upstream code.
#![allow(dead_code, clippy::manual_range_patterns)]

mod algo;
mod array;
mod chi_type;
mod consts;
mod hand;
mod macros;
mod mjai;
mod rankings;
mod state;
mod tile;
mod vec_ops;

use std::cell::RefCell;

#[derive(Default)]
struct Buffers {
    input: Vec<u8>,
    observation: Vec<f32>,
    mask: Vec<u8>,
    error: Vec<u8>,
}
thread_local! {
    static BUFFERS: RefCell<Buffers> = RefCell::new(Buffers::default());
}

#[unsafe(no_mangle)]
pub extern "C" fn reserve_input(length: usize) -> *mut u8 {
    BUFFERS.with_borrow_mut(|buffers| {
        buffers.input.resize(length, 0);
        buffers.input.as_mut_ptr()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn encode(at_kan_select: bool, seat: u8) -> usize {
    BUFFERS.with_borrow_mut(|buffers| {
        let result = (|| -> anyhow::Result<_> {
            anyhow::ensure!(seat < 4, "invalid Mortal seat");
            let events: Vec<mjai::Event> = serde_json::from_slice(&buffers.input)?;
            let mut state = state::PlayerState::new(seat);
            for (index, event) in events.iter().enumerate() {
                use anyhow::Context;
                state.update(event).with_context(|| format!("mjai event {index}"))?;
            }
            Ok(state.encode_obs(4, at_kan_select))
        })();
        match result {
            Ok((observation, mask)) => {
                buffers.observation = observation.into_raw_vec_and_offset().0;
                buffers.mask = mask.iter().copied().map(u8::from).collect();
                buffers.error.clear();
                buffers.observation.len()
            }
            Err(error) => {
                buffers.error = format!("{error:#}").into_bytes();
                0
            }
        }
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn observation_ptr() -> *const f32 {
    BUFFERS.with_borrow(|buffers| buffers.observation.as_ptr())
}

#[unsafe(no_mangle)]
pub extern "C" fn mask_ptr() -> *const u8 {
    BUFFERS.with_borrow(|buffers| buffers.mask.as_ptr())
}

#[unsafe(no_mangle)]
pub extern "C" fn error_ptr() -> *const u8 {
    BUFFERS.with_borrow(|buffers| buffers.error.as_ptr())
}

#[unsafe(no_mangle)]
pub extern "C" fn error_length() -> usize {
    BUFFERS.with_borrow(|buffers| buffers.error.len())
}
