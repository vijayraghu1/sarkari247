#![no_std]
use core::arch::wasm32::*;

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    unreachable()
}

// Two short strips, including the preceding row when continuing an image.
const SIZE: usize = 131072;
static mut INPUT: [u8; 2 * SIZE] = [0; 2 * SIZE];

#[no_mangle]
pub fn input() -> *mut u8 {
    (&raw mut INPUT).cast()
}

#[inline(always)]
unsafe fn diff(i: usize) -> v128 {
    let p = input().add(i);
    let load = |q: *const u8| u16x8_extend_low_u8x16(v128_load64_zero(q.cast()));
    i16x8_sub(load(p), load(p.add(SIZE)))
}

#[inline(always)]
fn square(d: v128) -> v128 {
    i32x4_dot_i16x8(d, d)
}

// Twice the squared error, including the change in horizontal and vertical contrast.
// Reset 32-bit SIMD accumulators each row (at most 640 pairs per lane).
#[no_mangle]
pub fn score(stride: usize, len: usize, skip: bool) -> f64 {
    if stride == 0 || stride > 5120 || stride % 4 != 0 || len > SIZE || len % stride != 0 {
        return -1.0;
    }
    // All reads stay in the two supplied strips. The host does not access them during a call.
    unsafe {
        let mut total = 0i64;
        let mut row = if skip { stride } else { 0 };
        while row < len {
            let mut acc = i32x4_splat(0);
            let mut prev = i16x8_splat(0);
            let mut i = row;
            while i + 8 <= row + stride {
                let d = diff(i);
                let left = if i == row {
                    i16x8_shuffle::<0, 1, 2, 3, 0, 1, 2, 3>(d, d)
                } else {
                    i16x8_shuffle::<4, 5, 6, 7, 8, 9, 10, 11>(prev, d)
                };
                acc = i32x4_add(acc, i32x4_shl(square(d), 1));
                acc = i32x4_add(acc, square(i16x8_sub(d, left)));
                if row > 0 {
                    acc = i32x4_add(acc, square(i16x8_sub(d, diff(i - stride))));
                }
                prev = d;
                i += 8;
            }
            total += i32x4_extract_lane::<0>(acc) as i64
                + i32x4_extract_lane::<1>(acc) as i64
                + i32x4_extract_lane::<2>(acc) as i64
                + i32x4_extract_lane::<3>(acc) as i64;
            // Odd widths leave one pixel.
            let delta = |k| *input().add(k) as i32 - *input().add(k + SIZE) as i32;
            while i < row + stride {
                let d = delta(i);
                let x = if i - row >= 4 { d - delta(i - 4) } else { 0 };
                let y = if row > 0 { d - delta(i - stride) } else { 0 };
                total += (2 * d * d + x * x + y * y) as i64;
                i += 1;
            }
            row += stride;
        }
        total as f64 * 0.5
    }
}
