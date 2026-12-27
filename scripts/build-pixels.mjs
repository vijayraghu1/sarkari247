import { execFileSync } from 'node:child_process';
for (const name of ['detail', 'grid', 'color']) {
  execFileSync(
    'rustc',
    [
      'native/pixels/' + name + '.rs',
      '--edition=2021',
      '--crate-type=cdylib',
      '--target=wasm32-unknown-unknown',
      '-Ctarget-feature=+simd128',
      '-Copt-level=3',
      '-Cpanic=abort',
      '-Cstrip=symbols',
      '-Clink-arg=-zstack-size=65536',
      '-o',
      'native/pixels/' + name + '.wasm',
    ],
    { stdio: 'inherit' },
  );
}
