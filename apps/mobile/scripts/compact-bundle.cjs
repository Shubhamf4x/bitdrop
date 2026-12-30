const fs = require('fs')
const path = require('path')
const Bundle = require('bare-bundle')
const { transformSync } = require('esbuild')

const file = path.resolve(process.argv[2])
const isScript = file.endsWith('.js')
const source = fs.readFileSync(file)

function readBundle() {
  if (!isScript) return Bundle.from(source)
  const holder = { exports: null }
  new Function('module', source.toString('utf8'))(holder)
  return Bundle.from(Buffer.from(holder.exports))
}

const input = readBundle()
const output = new Bundle()
output.id = input.id
output.imports = input.imports
output.resolutions = input.resolutions

for (const [key, data, mode] of input) {
  let contents = data
  if (/\.(js|mjs|cjs)$/.test(key)) {
    contents = Buffer.from(
      transformSync(data.toString('utf8'), {
        loader: 'js',
        charset: 'ascii',
        legalComments: 'none',
        minifyWhitespace: true,
        target: 'esnext'
      }).code
    )
  } else if (key.endsWith('.json')) {
    contents = Buffer.from(JSON.stringify(JSON.parse(data.toString('utf8'))))
  }
  output.write(key, contents, {
    mode,
    main: key === input.main,
    addon: input.addons.includes(key),
    asset: input.assets.includes(key)
  })
}

const packed = output.toBuffer()
const result = isScript
  ? Buffer.from(`module.exports = ${JSON.stringify(packed.toString('utf8'))}\n`)
  : packed
fs.writeFileSync(file, result)
console.log(`${path.basename(file)}: ${source.length} to ${result.length} bytes`)
