import { dirname, join, relative } from 'node:path'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'

const appDirectory = fileURLToPath(new URL('../../', import.meta.url))

export async function createProject(t, files) {
  const root = await mkdtemp(join(tmpdir(), 'cnc-source-check-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const put = async (path, source) => {
    const file = join(root, path)
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, source)
    return file
  }
  for (const [path, source] of Object.entries(files)) await put(path, source)
  return {
    root,
    put,
    sourceDirectory: join(root, 'src'),
    sourcePath: (path) => relative(appDirectory, join(root, path)).replaceAll('\\', '/')
  }
}

export async function recordReferenceBaseline(t, project, filename, baseline) {
  const baselinePath = 'app/scripts/' + filename
  await project.put(baselinePath, JSON.stringify(baseline))
  const gitEnvironment = {
    ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_'))),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: join(project.root, 'gitconfig'),
    GIT_DIR: join(project.root, '.git'),
    GIT_WORK_TREE: project.root
  }
  const git = (...args) => execFileSync('git', args, { cwd: project.root, env: gitEnvironment })
  git('init', '--quiet', '--template=')
  git('add', '--', baselinePath)
  git(
    '-c',
    'core.hooksPath=/dev/null',
    '-c',
    'commit.gpgSign=false',
    '-c',
    'user.name=Test',
    '-c',
    'user.email=test@example.invalid',
    'commit',
    '--quiet',
    '-m',
    'test: ✅ record reference baseline'
  )
  git('update-ref', 'refs/remotes/origin/fixture', 'HEAD')
  for (const [key, value] of Object.entries({
    GIT_DIR: gitEnvironment.GIT_DIR,
    GITHUB_BASE_REF: 'fixture'
  })) {
    const previous = process.env[key]
    process.env[key] = value
    t.after(() => {
      if (previous === undefined) delete process.env[key]
      else process.env[key] = previous
    })
  }
}
