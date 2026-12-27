#![no_std]
use core::arch::wasm32::*;

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    unreachable()
}

const CAP: usize = 12_000_000;
static mut GRAY: [u8; CAP] = [0; CAP];
static mut RULES: [[u32; 3]; 5000] = [[0; 3]; 5000];

#[no_mangle]
pub fn input() -> *mut u8 {
    (&raw mut GRAY).cast()
}
#[no_mangle]
pub fn output() -> *mut [u32; 3] {
    (&raw mut RULES).cast()
}

#[derive(Default, Copy, Clone)]
struct Run {
    first: usize,
    last: usize,
    active: bool,
}

struct Scan {
    minimum: f64,
    n: usize,
}

impl Scan {
    // Two missing pixels are allowed at rule intersections. Long segments
    // are joined separately by the same code as the JS fallback.
    #[inline(always)]
    fn hit(&mut self, run: &mut Run, point: usize, pos: usize) -> bool {
        if !run.active || pos > run.last + 3 {
            if run.active && (run.last - run.first) as f64 >= self.minimum {
                if self.n == 5000 {
                    return false;
                }
                unsafe {
                    *output().add(self.n) = [point as u32, run.first as u32, run.last as u32];
                }
                self.n += 1;
            }
            run.active = true;
            run.first = pos;
        }
        run.last = pos;
        true
    }
}

// All lanes are within the row. Leave two neighbours on either side.
#[inline(always)]
unsafe fn mask(k: usize, step: usize) -> u32 {
    let load = |index| v128_load(input().add(index).cast());
    let limit = u8x16_add_sat(load(k), u8x16_splat(18));
    u8x16_bitmask(u8x16_gt(u8x16_max(load(k - step), load(k + step)), limit)) as u32
}

#[inline(always)]
unsafe fn dark(k: usize, step: usize) -> bool {
    let p = input().add(k);
    (*p).saturating_add(18) < (*p.sub(step)).max(*p.add(step))
}

#[no_mangle]
pub fn scan(w: usize, h: usize, vertical: bool, minimum: f64) -> usize {
    if w < 5 || h < 5 || w > CAP / h {
        return 0;
    }
    let mut s = Scan { minimum, n: 0 };
    // Dimensions bound all offsets to GRAY. The host copies results before the next pass.
    unsafe {
        if vertical {
            let mut x = 2;
            while x + 16 <= w - 2 {
                let mut runs = [Run::default(); 16];
                for y in 0..h {
                    let mut bits = mask(y * w + x, 2);
                    while bits != 0 {
                        let lane = bits.trailing_zeros() as usize;
                        if !s.hit(&mut runs[lane], x + lane, y) {
                            return 0;
                        }
                        bits &= bits - 1;
                    }
                }
                for (i, run) in runs.iter_mut().enumerate() {
                    if !s.hit(run, x + i, h + 4) {
                        return 0;
                    }
                }
                x += 16;
            }
            for col in x..w - 2 {
                let mut run = Run::default();
                for y in 0..h {
                    if dark(y * w + col, 2) && !s.hit(&mut run, col, y) {
                        return 0;
                    }
                }
                if !s.hit(&mut run, col, h + 4) {
                    return 0;
                }
            }
        } else {
            for y in 2..h - 2 {
                let mut run = Run::default();
                let mut x = 0;
                while x + 16 <= w {
                    let mut bits = mask(y * w + x, 2 * w);
                    while bits != 0 {
                        if !s.hit(&mut run, y, x + bits.trailing_zeros() as usize) {
                            return 0;
                        }
                        bits &= bits - 1;
                    }
                    x += 16;
                }
                for col in x..w {
                    if dark(y * w + col, 2 * w) && !s.hit(&mut run, y, col) {
                        return 0;
                    }
                }
                if !s.hit(&mut run, y, w + 4) {
                    return 0;
                }
            }
        }
    }
    s.n
}
