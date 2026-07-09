//! 守宪法：无系统污染（constitution §0.2 / §3，SM9）。
//!
//! F00 全流程不写盘，此处为**诚实占位**：断言样例纯函数 `normalize_path` 无副作用
//! （同输入同输出、多次调用稳定）。真实的写盘路径约束验证随 F01（首个写盘特性）落地。

use dora_box_lib::core::path::normalize_path;

#[test]
fn normalize_path_is_pure() {
    let input = "foo\\\\bar//baz";
    let first = normalize_path(input).unwrap();
    let second = normalize_path(input).unwrap();
    assert_eq!(first, second, "纯函数：同输入必须同输出");
}

#[test]
fn normalize_path_does_not_panic_on_edge_inputs() {
    for input in ["", "   ", "a", "a/b/c", "///", "a\\b"] {
        let _ = normalize_path(input);
    }
}

// 说明：F00 不产生任何文件系统写入，故此处不断言目录边界。
// 真实的"所有写盘路径必须位于工作目录内"约束，随 F01 首个写盘特性以真实/临时目录验证。
