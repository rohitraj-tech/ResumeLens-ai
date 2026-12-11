#!/usr/bin/env bash
# Temporary Redis 7 instances for compatibility testing on Ubuntu 24.04.
# This downloads packages to a unique /tmp directory; it does not install a service.
set -eu
test_dir=$(mktemp -d /tmp/resumelens-redis7-XXXXXX)
cd "$test_dir"
apt-get download redis-tools=5:7.0.15-1build2 libatomic1=14-20240412-0ubuntu1 liblzf1 libjemalloc2
for package in ./*.deb; do
  dpkg-deb -x "$package" "$test_dir/root"
done
ln -s redis-check-rdb "$test_dir/root/usr/bin/redis-server"
export LD_LIBRARY_PATH="$test_dir/root/usr/lib/x86_64-linux-gnu"
mkdir "$test_dir/queue" "$test_dir/cache"
"$test_dir/root/usr/bin/redis-server" --version
"$test_dir/root/usr/bin/redis-server" --bind 127.0.0.1 --port 6390 --dir "$test_dir/queue" --appendonly yes --appendfsync always --maxmemory 128mb --maxmemory-policy noeviction --daemonize no &
queue_pid=$!
"$test_dir/root/usr/bin/redis-server" --bind 127.0.0.1 --port 6391 --dir "$test_dir/cache" --save '' --appendonly no --maxmemory 64mb --maxmemory-policy allkeys-lru --daemonize no &
cache_pid=$!
trap 'kill "$queue_pid" "$cache_pid" 2>/dev/null || true' EXIT INT TERM
printf 'Temporary Redis data and packages: %s\n' "$test_dir"
wait
