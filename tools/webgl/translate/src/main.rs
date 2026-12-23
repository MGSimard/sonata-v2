// Turns WGSL into the GLSL that WebGL2 reads. Takes a list of { code, stage, entry, constants } on stdin and answers in the same order.
use naga::{back::glsl, front::wgsl, proc::BoundsCheckPolicies, valid, ShaderStage};
use serde_json::{json, Value};
use std::io::Read;

fn translate(job: &Value) -> Result<Value, String> {
    let code = job["code"].as_str().unwrap();
    let entry = job["entry"].as_str().unwrap();
    let stage = if job["stage"] == "vertex" { ShaderStage::Vertex } else { ShaderStage::Fragment };
    let module = wgsl::parse_str(code).map_err(|e| e.emit_to_string(code))?;
    let mut validator = valid::Validator::new(valid::ValidationFlags::all(), valid::Capabilities::all());
    let info = validator.validate(&module).map_err(|e| e.emit_to_string(code))?;
    let constants = job["constants"].as_object().map(|all| all.iter().map(|(name, value)| (name.clone(), value.as_f64().unwrap())).collect()).unwrap_or_default();
    let (module, info) = naga::back::pipeline_constants::process_overrides(&module, &info, Some((stage, entry)), &constants).map_err(|e| format!("{e:?}"))?;
    let options = glsl::Options {
        version: glsl::Version::Embedded { version: 300, is_webgl: true },
        writer_flags: glsl::WriterFlags::ADJUST_COORDINATE_SPACE,
        ..Default::default()
    };
    let pipeline = glsl::PipelineOptions { shader_stage: stage, entry_point: entry.into(), multiview: None };
    let mut text = String::new();
    let made = glsl::Writer::new(&mut text, &module, &info, &options, &pipeline, BoundsCheckPolicies::default())
        .and_then(|mut writer| writer.write())
        .map_err(|e| format!("{e:?}"))?;
    let place = |handle: naga::Handle<naga::GlobalVariable>| {
        let binding = module.global_variables[handle].binding.as_ref().unwrap();
        json!([binding.group, binding.binding])
    };
    let mut pictures: Vec<Value> = made.texture_mapping.iter().map(|(name, map)| json!({ "name": name, "at": place(map.texture), "sampler": map.sampler.map(&place) })).collect();
    let mut blocks: Vec<Value> = made.uniforms.iter().map(|(handle, name)| json!({ "name": name, "at": place(*handle) })).collect();
    pictures.sort_by_key(|one| one["name"].to_string());
    blocks.sort_by_key(|one| one["name"].to_string());
    Ok(json!({ "glsl": text, "pictures": pictures, "blocks": blocks }))
}

fn main() {
    let mut input = String::new();
    std::io::stdin().read_to_string(&mut input).unwrap();
    let jobs: Vec<Value> = serde_json::from_str(&input).unwrap();
    let answers: Vec<Value> = jobs.iter().map(|job| translate(job).unwrap_or_else(|error| json!({ "error": error }))).collect();
    println!("{}", serde_json::to_string(&answers).unwrap());
}
