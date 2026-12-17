"""CLI contract tests; no containers are started."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]


class ComposeLauncherTests(unittest.TestCase):
    def run_launcher(self, *args, version='2', info_exit='0'):
        with tempfile.TemporaryDirectory() as directory:
            docker = Path(directory) / 'docker'
            docker.write_text('''#!/usr/bin/env python3
import json, os, sys
if sys.argv[1] == "info":
    print(os.environ["TEST_CGROUP_VERSION"])
    sys.exit(int(os.environ["TEST_INFO_EXIT"]))
print(json.dumps(sys.argv[1:]))
''')
            docker.chmod(0o755)
            return subprocess.run(
                ['bash', str(ROOT / 'scripts/compose.sh'), *args], cwd=directory,
                env={**os.environ, 'PATH': directory + ':' + os.environ['PATH'],
                     'TEST_CGROUP_VERSION': version, 'TEST_INFO_EXIT': info_exit},
                text=True, capture_output=True)

    def test_auto_selects_daemon_version_from_any_directory(self):
        for version in ['1', '2']:
            with self.subTest(version=version):
                result = self.run_launcher('up', '-d', version=version)
                self.assertEqual(result.returncode, 0, result.stderr)
                args = json.loads(result.stdout)
                self.assertIn(str(ROOT / f'docker-compose.cgroup-v{version}.yml'), args)
                self.assertEqual(args[-2:], ['up', '-d'])

    def test_manual_matching_version(self):
        result = self.run_launcher('--cgroup', 'v1', 'config', version='1')
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_mismatch_does_not_run_compose(self):
        result = self.run_launcher('--cgroup', 'v1', 'up', '-d')
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('v1', result.stderr)
        self.assertIn('v2', result.stderr)
        self.assertEqual(result.stdout, '')

    def test_prod_overlay_and_argument_boundaries(self):
        result = self.run_launcher('--prod', '--cgroup', 'v2', 'exec', 'web', 'echo', 'a b')
        self.assertEqual(result.returncode, 0, result.stderr)
        args = json.loads(result.stdout)
        self.assertIn(str(ROOT / 'docker-compose.prod.yml'), args)
        self.assertEqual(args[-4:], ['exec', 'web', 'echo', 'a b'])

    def test_unknown_daemon_version_fails(self):
        result = self.run_launcher('up', version='unknown')
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(result.stdout, '')

    def test_unavailable_daemon_fails_even_with_manual_version(self):
        result = self.run_launcher('--cgroup', 'v2', 'up', info_exit='1')
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(result.stdout, '')

    def test_invalid_options(self):
        for args in [('--cgroup',), ('--cgroup', 'v3', 'up'), ('--unknown',), ()]:
            with self.subTest(args=args):
                result = self.run_launcher(*args)
                self.assertNotEqual(result.returncode, 0)

    def test_help_without_daemon(self):
        result = self.run_launcher('--help', info_exit='1')
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('--cgroup', result.stdout)


class ComposeConfigurationTests(unittest.TestCase):
    def test_versions_with_development_and_production(self):
        for version in ['1', '2']:
            for production in [False, True]:
                with self.subTest(version=version, production=production):
                    args = ['docker', 'compose', '-f', str(ROOT / 'docker-compose.yml'),
                            '-f', str(ROOT / f'docker-compose.cgroup-v{version}.yml')]
                    if production:
                        args += ['-f', str(ROOT / 'docker-compose.prod.yml')]
                    result = subprocess.run(args + ['config', '--format', 'json'],
                                            text=True, capture_output=True)
                    self.assertEqual(result.returncode, 0, result.stderr)
                    services = json.loads(result.stdout)['services']
                    worker = services['workers']
                    expected_image = 'judge0/judge0:1.13.1' if version == '1' else 'mrkushalsm/judge0:cgv2'
                    self.assertEqual(worker['image'], expected_image)
                    self.assertEqual(services['server']['image'], expected_image)
                    self.assertEqual(worker['cgroup'], 'host' if version == '1' else 'private')
                    mounts = [v['target'] for v in worker['volumes']]
                    if version == '1':
                        self.assertEqual(worker['command'], ['./scripts/workers'])
                        self.assertNotIn('/usr/local/bin/start-workers.sh', mounts)
                    else:
                        self.assertEqual(worker['command'], ['bash', '/usr/local/bin/start-workers.sh'])
                        self.assertIn('/usr/local/bin/start-workers.sh', mounts)
                    self.assertEqual(services['web']['environment']['NODE_ENV'],
                                     'production' if production else 'development')


if __name__ == '__main__':
    unittest.main()
