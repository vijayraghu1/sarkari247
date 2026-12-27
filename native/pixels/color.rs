#![no_std]
use core::arch::wasm32::*;

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    unreachable()
}

const SIZE: usize = 131072;
static mut INPUT: [u8; SIZE] = [0; SIZE];
#[no_mangle]
pub fn input() -> *mut u8 {
    (&raw mut INPUT).cast()
}

#[inline(always)]
fn gray(p: v128, weighted: bool) -> v128 {
    let channel = |shift| v128_and(u32x4_shr(p, shift), i32x4_splat(255));
    let (r, g, b) = (channel(0), channel(8), channel(16));
    let mul = |v, k| i32x4_mul(v, i32x4_splat(k));
    if weighted {
        u32x4_shr(i32x4_add(i32x4_add(mul(r, 77), mul(g, 150)), mul(b, 29)), 8)
    } else {
        // Exact floor(sum / 3) for the possible RGB sums 0..=765.
        u32x4_shr(mul(i32x4_add(i32x4_add(r, g), b), 21846), 16)
    }
}

// Input is padded to a group of 16 pixels. Write behind the read cursor.
#[no_mangle]
pub fn convert(len: usize, weighted: bool) {
    if len > SIZE || len % 64 != 0 {
        return;
    }
    unsafe {
        let load = |i| gray(v128_load(input().add(i).cast()), weighted);
        for i in (0..len).step_by(64) {
            let a = u16x8_narrow_i32x4(load(i), load(i + 16));
            let b = u16x8_narrow_i32x4(load(i + 32), load(i + 48));
            v128_store(input().add(i / 4).cast(), u8x16_narrow_i16x8(a, b));
        }
    }
}

#[no_mangle]
pub fn bgra(len: usize) {
    if len > SIZE || len % 16 != 0 {
        return;
    }
    unsafe {
        for i in (0..len).step_by(16) {
            let p = input().add(i).cast();
            let d = v128_load(p);
            v128_store(
                p,
                i8x16_shuffle::<2, 1, 0, 3, 6, 5, 4, 7, 10, 9, 8, 11, 14, 13, 12, 15>(d, d),
            );
        }
    }
}
