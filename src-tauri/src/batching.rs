use crate::models::{BatchFile, UploadPlan};

/// A single commit must stay small enough not to time out on ModelScope.
/// Individual files larger than this still get their own commit — they cannot
/// be split by this layer.
pub const MAX_BATCH_BYTES: u64 = 3 * 1024 * 1024 * 1024;

/// Files per commit. The goal is at most five commits for ordinary uploads,
/// while staying inside the SDK-friendly 200–400 band for very large folders.
pub fn batch_size_for_count(total_files: usize) -> usize {
    match total_files {
        0 => 0,
        1 => 1,
        2..=15 => 2,
        16..=100 => ((total_files + 4) / 5).max(5),
        101..=500 => (total_files + 4) / 5,
        _ => ((total_files + 4) / 5).clamp(200, 400),
    }
}

/// Builds the ordered batches for a set of files. Both the file-count rule and
/// the per-commit byte cap are applied; indices refer to the input slice.
pub fn plan_upload(files: &[BatchFile]) -> UploadPlan {
    let total_files = files.len();
    let total_size = files.iter().map(|file| file.size).sum();
    let batch_size = batch_size_for_count(total_files);

    let mut batches: Vec<Vec<usize>> = Vec::new();
    let mut current: Vec<usize> = Vec::new();
    let mut current_bytes: u64 = 0;

    for (index, file) in files.iter().enumerate() {
        if !current.is_empty()
            && (current.len() >= batch_size
                || current_bytes.saturating_add(file.size) > MAX_BATCH_BYTES)
        {
            batches.push(std::mem::take(&mut current));
            current_bytes = 0;
        }
        current.push(index);
        current_bytes = current_bytes.saturating_add(file.size);
    }
    if !current.is_empty() {
        batches.push(current);
    }

    UploadPlan {
        total_files,
        total_size,
        batch_size,
        max_batch_bytes: MAX_BATCH_BYTES,
        estimated_commits: batches.len(),
        batches,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn batch_size_rules() {
        assert_eq!(batch_size_for_count(0), 0);
        assert_eq!(batch_size_for_count(1), 1);
        assert_eq!(batch_size_for_count(2), 2);
        assert_eq!(batch_size_for_count(10), 2);
        assert_eq!(batch_size_for_count(15), 2);
        assert_eq!(batch_size_for_count(16), 5);
        assert_eq!(batch_size_for_count(50), 10);
        assert_eq!(batch_size_for_count(100), 20);
        assert_eq!(batch_size_for_count(101), 21);
        assert_eq!(batch_size_for_count(200), 40);
        assert_eq!(batch_size_for_count(500), 100);
        assert_eq!(batch_size_for_count(501), 200);
        assert_eq!(batch_size_for_count(1000), 200);
        assert_eq!(batch_size_for_count(2000), 400);
    }

    #[test]
    fn five_commits_for_a_small_folder() {
        let files: Vec<BatchFile> = (0..10)
            .map(|index| BatchFile {
                path: format!("/tmp/file-{index}"),
                name: format!("file-{index}"),
                size: 1024,
            })
            .collect();
        let plan = plan_upload(&files);
        assert_eq!(plan.total_files, 10);
        assert_eq!(plan.batch_size, 2);
        assert_eq!(plan.estimated_commits, 5);
        assert_eq!(plan.batches.iter().flatten().count(), 10);
    }

    #[test]
    fn size_cap_splits_a_batch() {
        let files: Vec<BatchFile> = (0..6)
            .map(|index| BatchFile {
                path: format!("/tmp/big-{index}"),
                name: format!("big-{index}"),
                size: 2 * 1024 * 1024 * 1024,
            })
            .collect();
        let plan = plan_upload(&files);
        assert_eq!(plan.batch_size, 2);
        assert_eq!(plan.estimated_commits, 6);
        assert!(plan.batches.iter().all(|batch| batch.len() == 1));
    }

    #[test]
    fn huge_folder_stays_in_the_200_to_400_band() {
        let files: Vec<BatchFile> = (0..1000)
            .map(|index| BatchFile {
                path: format!("/tmp/f-{index}"),
                name: format!("f-{index}"),
                size: 512,
            })
            .collect();
        let plan = plan_upload(&files);
        assert_eq!(plan.batch_size, 200);
        assert_eq!(plan.estimated_commits, 5);
    }
}
